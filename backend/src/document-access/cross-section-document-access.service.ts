import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CaseFile } from '../case-management/case-file.entity/case-file.entity';
import { Document } from '../documents/document.entity/document.entity';
import { Notification } from '../notifications/notification.entity';
import { Section } from '../sections/section.entity/section.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { SecurityClassification } from '../security-classification.enum';
import { DocumentAccessService, Step6Actor, Step6Scope } from './document-access.service';
import { CrossSectionAccessStatus, CrossSectionDocumentAccessRequest } from './cross-section-document-access.entity';

const STAFF = 'staff';
const OFFICER = 'officer';

@Injectable()
export class CrossSectionDocumentAccessService {
  constructor(
    @InjectRepository(CrossSectionDocumentAccessRequest)
    private readonly requests: Repository<CrossSectionDocumentAccessRequest>,
    @InjectRepository(UserSectionAssignment)
    private readonly assignments: Repository<UserSectionAssignment>,
    private readonly access: DocumentAccessService,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  async listMine(actor: Step6Actor, documentId?: number) {
    const scope = await this.access.resolveScope(actor);
    this.assertOperationalSectionRole(scope);
    const qb = this.requests.createQueryBuilder('request')
      .leftJoin('request.document', 'document').addSelect(['document.id','document.document_number','document.title','document.classification'])
      .leftJoin('request.ownerSection', 'owner').addSelect(['owner.id','owner.name'])
      .leftJoin('request.requesterSection', 'requesterSection').addSelect(['requesterSection.id','requesterSection.name'])
      .andWhere('request.department_id = :departmentId', { departmentId: scope.departmentId })
      .andWhere('document.classification <> :topSecret', { topSecret: SecurityClassification.TOP_SECRET });
    if (documentId !== undefined) {
      if (!Number.isInteger(documentId) || documentId < 1) throw new BadRequestException('document_id must be a positive integer.');
      qb.andWhere('request.document_id = :documentId', { documentId });
    }
    let canDecideForSection = false;
    if (scope.roleCode === OFFICER) {
      const responsibleAssignment = await this.assignments.createQueryBuilder('assignment')
        .where('assignment.user_id = :userId AND assignment.section_id = :sectionId', { userId: scope.user.id, sectionId: scope.sectionId })
        .andWhere('assignment.end_date IS NULL AND assignment.is_responsible_officer = 1')
        .getOne();
      if (responsibleAssignment) {
        canDecideForSection = true;
        qb.andWhere('(request.requested_by = :userId OR request.owner_section_id = :sectionId)', { userId: scope.user.id, sectionId: scope.sectionId });
      } else {
        qb.andWhere('request.requested_by = :userId', { userId: scope.user.id });
      }
    } else {
      qb.andWhere('request.requested_by = :userId', { userId: scope.user.id });
    }
    const items = await qb.orderBy('request.created_at', 'DESC').addOrderBy('request.id', 'DESC').getMany();
    return items.map((item) => ({
      ...item,
      is_requester: Number(item.requested_by) === Number(scope.user.id),
      is_owner_section_request: canDecideForSection && Number(item.owner_section_id) === Number(scope.sectionId),
    }));
  }

  async requestAccess(actor: Step6Actor, documentId: number, reason: string) {
    return this.dataSource.transaction(async manager => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertOperationalSectionRole(scope);
      this.validateReason(reason);
      const document = await this.getDocument(manager, documentId);
      const ownerSectionId = await this.getOwnerSectionId(manager, document);
      if (document.classification === SecurityClassification.TOP_SECRET) throw new ForbiddenException('Top Secret Documents are excluded from cross-Section access.');
      this.access.assertViewClassification(scope, document.classification, document.department_id);
      if (Number(document.department_id) !== Number(scope.departmentId)) throw new ForbiddenException('Cross-Section access is limited to your Department.');
      if (Number(ownerSectionId) === Number(scope.sectionId)) throw new BadRequestException('The Document belongs to your own Section.');
      const owner = await this.getActiveSection(manager, ownerSectionId);
      const requesterSection = await this.getActiveSection(manager, Number(scope.sectionId));
      if (Number(owner.department_id) !== Number(requesterSection.department_id)) throw new ForbiddenException('The Sections must belong to the same Department.');
      if (await this.hasActiveGrant(manager, document.id, scope.user.id, ownerSectionId)) throw new ConflictException('You already have active access to this Document.');
      const existing = await manager.getRepository(CrossSectionDocumentAccessRequest).createQueryBuilder('request')
        .where('request.document_id = :documentId AND request.requested_by = :userId', { documentId, userId: scope.user.id })
        .andWhere('request.status = :pending', { pending: CrossSectionAccessStatus.PENDING }).getOne();
      if (existing) throw new ConflictException('You already have a pending request for this Document.');
      const request = manager.create(CrossSectionDocumentAccessRequest, {
        document_id: document.id, department_id: document.department_id, owner_section_id: ownerSectionId,
        requester_section_id: Number(scope.sectionId), requested_by: scope.user.id,
        status: CrossSectionAccessStatus.PENDING, granted_days: 0, reason: reason.trim(),
        reviewed_by: null, reviewed_at: null, decision_reason: null, expires_at: null,
        renewal_of_id: null, revoked_by: null, revoked_at: null, revocation_reason: null,
      });
      const saved = await manager.save(request);
      await this.notifyOwnerOfficers(manager, ownerSectionId, saved.id, 'cross_section_access_requested', 'Document access request', 'A Staff or Officer requested access to a Document in your Section.');
      await this.audit.create({ user_id: scope.user.id, action: 'CROSS_SECTION_ACCESS_REQUESTED', entity_type: 'cross_section_document_access_request', entity_id: saved.id, description: 'Cross-Section Document access requested.', old_values: null, new_values: this.snapshot(saved) }, manager);
      return saved;
    });
  }

  async approve(actor: Step6Actor, requestId: number, durationDays: number, reason: string) {
    return this.decide(actor, requestId, reason, async (manager, scope, request) => {
      if (!Number.isSafeInteger(durationDays) || durationDays < 1) throw new BadRequestException('Access duration must be a positive whole number of days.');
      const document = await this.getDocument(manager, request.document_id);
      if (request.renewal_of_id) {
        const original = await manager.getRepository(CrossSectionDocumentAccessRequest).findOne({ where: { id: request.renewal_of_id } });
        if (!original || original.status !== CrossSectionAccessStatus.APPROVED || original.revoked_at) {
          throw new ConflictException('The original access grant was revoked; this renewal cannot be approved.');
        }
      }
      if (document.classification === SecurityClassification.TOP_SECRET) throw new ForbiddenException('Top Secret Documents cannot receive cross-Section grants.');
      request.status = CrossSectionAccessStatus.APPROVED;
      request.granted_days = durationDays;
      request.expires_at = new Date(Date.now() + durationDays * 86400000);
      if (!Number.isFinite(request.expires_at.getTime())) throw new BadRequestException('The requested access duration is too large.');
      request.reviewed_by = scope.user.id; request.reviewed_at = new Date(); request.decision_reason = reason.trim();
      await manager.save(request);
      await this.notify(manager, request.requested_by, request.renewal_of_id ? 'cross_section_access_renewal_approved' : 'cross_section_access_approved', request.renewal_of_id ? 'Document access renewed' : 'Document access approved', `Access is approved for ${durationDays} days.`, `/documents?document_id=${request.document_id}`);
      await this.audit.create({ user_id: scope.user.id, action: request.renewal_of_id ? 'CROSS_SECTION_ACCESS_RENEWAL_APPROVED' : 'CROSS_SECTION_ACCESS_APPROVED', entity_type: 'cross_section_document_access_request', entity_id: request.id, description: 'Cross-Section Document access approved.', old_values: null, new_values: this.snapshot(request) }, manager);
      return request;
    });
  }

  async reject(actor: Step6Actor, requestId: number, reason: string) {
    return this.decide(actor, requestId, reason, async (manager, scope, request) => {
      request.status = CrossSectionAccessStatus.REJECTED; request.reviewed_by = scope.user.id; request.reviewed_at = new Date(); request.decision_reason = reason.trim();
      await manager.save(request);
      await this.notify(manager, request.requested_by, request.renewal_of_id ? 'cross_section_access_renewal_rejected' : 'cross_section_access_rejected', request.renewal_of_id ? 'Document access renewal rejected' : 'Document access rejected', reason.trim(), `/documents/${request.document_id}`);
      await this.audit.create({ user_id: scope.user.id, action: request.renewal_of_id ? 'CROSS_SECTION_ACCESS_RENEWAL_REJECTED' : 'CROSS_SECTION_ACCESS_REJECTED', entity_type: 'cross_section_document_access_request', entity_id: request.id, description: 'Cross-Section Document access rejected.', old_values: null, new_values: this.snapshot(request) }, manager);
      return request;
    });
  }

  async renew(actor: Step6Actor, requestId: number, reason: string) {
    return this.dataSource.transaction(async manager => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertOperationalSectionRole(scope); this.validateReason(reason);
      const original = await this.getRequest(manager, requestId);
      if (Number(original.requested_by) !== Number(scope.user.id) || Number(original.requester_section_id) !== Number(scope.sectionId)) throw new ForbiddenException('Only the original requester may renew this access.');
      if (original.status !== CrossSectionAccessStatus.APPROVED || !original.expires_at || original.expires_at.getTime() <= Date.now()) throw new BadRequestException('Only active access can be renewed before expiry.');
      const originalDocument = await this.getDocument(manager, original.document_id);
      if (originalDocument.classification === SecurityClassification.TOP_SECRET) throw new ForbiddenException('Top Secret Documents are excluded from cross-Section access renewal.');
      this.access.assertViewClassification(scope, originalDocument.classification, originalDocument.department_id);
      if (Number(originalDocument.department_id) !== Number(scope.departmentId)) throw new ForbiddenException('Cross-Section access is limited to your Department.');
      if (await this.getOwnerSectionId(manager, originalDocument) !== Number(original.owner_section_id)) throw new ConflictException('The Document owner Section changed; request access again from the current owner Section.');
      const pending = await manager.getRepository(CrossSectionDocumentAccessRequest).findOne({ where: { renewal_of_id: original.id, status: CrossSectionAccessStatus.PENDING } });
      if (pending) throw new ConflictException('A renewal request is already pending.');
      const renewal = manager.create(CrossSectionDocumentAccessRequest, {
        document_id: original.document_id, department_id: original.department_id, owner_section_id: original.owner_section_id,
        requester_section_id: original.requester_section_id, requested_by: scope.user.id, status: CrossSectionAccessStatus.PENDING,
        granted_days: 0, reason: reason.trim(), reviewed_by: null, reviewed_at: null, decision_reason: null,
        expires_at: null, renewal_of_id: original.id, revoked_by: null, revoked_at: null, revocation_reason: null,
      });
      const saved = await manager.save(renewal);
      await this.notifyOwnerOfficers(manager, original.owner_section_id, saved.id, 'cross_section_access_renewal_requested', 'Document access renewal', 'A Staff or Officer requested to renew Document access.');
      await this.audit.create({ user_id: scope.user.id, action: 'CROSS_SECTION_ACCESS_RENEWAL_REQUESTED', entity_type: 'cross_section_document_access_request', entity_id: saved.id, description: 'Cross-Section access renewal requested.', old_values: null, new_values: this.snapshot(saved) }, manager);
      return saved;
    });
  }

  async revoke(actor: Step6Actor, requestId: number, reason: string) {
    return this.dataSource.transaction(async manager => {
      const scope = await this.access.resolveScope(actor, manager);
      await this.assertOwnerOfficer(manager, scope); this.validateReason(reason);
      const request = await this.getRequest(manager, requestId);
      if (Number(request.owner_section_id) !== Number(scope.sectionId) || request.status !== CrossSectionAccessStatus.APPROVED || !request.expires_at || request.expires_at.getTime() <= Date.now()) throw new ForbiddenException('Only active access granted by your Section can be revoked.');
      const document = await this.getDocument(manager, request.document_id);
      if (await this.getOwnerSectionId(manager, document) !== Number(request.owner_section_id)) throw new ConflictException('The Document owner Section changed; this grant is no longer active.');
      const revokedAt = new Date();
      await manager.getRepository(CrossSectionDocumentAccessRequest).createQueryBuilder()
        .update(CrossSectionDocumentAccessRequest)
        .set({ status: CrossSectionAccessStatus.REVOKED, revoked_by: scope.user.id, revoked_at: revokedAt, revocation_reason: reason.trim() })
        .where('document_id = :documentId AND requested_by = :requesterId AND owner_section_id = :ownerSectionId', {
          documentId: request.document_id, requesterId: request.requested_by, ownerSectionId: request.owner_section_id,
        })
        .andWhere('status = :approved AND expires_at > :now AND revoked_at IS NULL', {
          approved: CrossSectionAccessStatus.APPROVED, now: revokedAt,
        }).execute();
      request.status = CrossSectionAccessStatus.REVOKED; request.revoked_by = scope.user.id; request.revoked_at = revokedAt; request.revocation_reason = reason.trim();
      await this.notify(manager, request.requested_by, 'cross_section_access_revoked', 'Document access revoked', reason.trim(), `/documents/${request.document_id}`);
      await this.audit.create({ user_id: scope.user.id, action: 'CROSS_SECTION_ACCESS_REVOKED', entity_type: 'cross_section_document_access_request', entity_id: request.id, description: 'All active grants for this requester and Document were revoked.', old_values: null, new_values: this.snapshot(request) }, manager);
      return request;
    });
  }

  async findActiveGrant(manager: EntityManager, documentId: number, userId: number, ownerSectionId: number): Promise<CrossSectionDocumentAccessRequest | null> {
    const now = new Date();
    return manager.getRepository(CrossSectionDocumentAccessRequest).createQueryBuilder('request')
      .where('request.document_id = :documentId AND request.requested_by = :userId AND request.owner_section_id = :ownerSectionId', { documentId, userId, ownerSectionId })
      .andWhere('request.status = :approved', { approved: CrossSectionAccessStatus.APPROVED })
      .andWhere('request.expires_at > :now', { now }).andWhere('request.revoked_at IS NULL')
      .orderBy('request.expires_at', 'DESC').getOne();
  }

  async hasActiveGrant(manager: EntityManager, documentId: number, userId: number, ownerSectionId: number): Promise<boolean> {
    return !!(await this.findActiveGrant(manager, documentId, userId, ownerSectionId));
  }

  private async decide(actor: Step6Actor, requestId: number, reason: string, operation: (manager: EntityManager, scope: Step6Scope, request: CrossSectionDocumentAccessRequest) => Promise<CrossSectionDocumentAccessRequest>) {
    return this.dataSource.transaction(async manager => {
      const scope = await this.access.resolveScope(actor, manager); await this.assertOwnerOfficer(manager, scope); this.validateReason(reason);
      const request = await manager.getRepository(CrossSectionDocumentAccessRequest).createQueryBuilder('request').setLock('pessimistic_write').where('request.id = :requestId', { requestId }).getOne();
      if (!request) throw new NotFoundException('Access request not found.');
      if (Number(request.owner_section_id) !== Number(scope.sectionId)) throw new ForbiddenException('Only the owner Section Officer may decide this request.');
      const document = await this.getDocument(manager, request.document_id);
      if (await this.getOwnerSectionId(manager, document) !== Number(request.owner_section_id)) throw new ConflictException('The Document owner Section changed; this request is no longer valid.');
      if (request.status !== CrossSectionAccessStatus.PENDING) throw new ConflictException('This request is no longer pending.');
      return operation(manager, scope, request);
    });
  }

  private assertOperationalSectionRole(scope: Step6Scope) {
    this.access.assertOperational(scope);
    if (scope.roleCode !== STAFF && scope.roleCode !== OFFICER) {
      throw new ForbiddenException('This action is limited to Staff and Officers.');
    }
    if (!scope.departmentId || !scope.sectionId) {
      throw new ForbiddenException('An active Department and Section assignment is required.');
    }
  }
  private async assertOwnerOfficer(manager: EntityManager, scope: Step6Scope) {
    this.access.assertOperational(scope);
    if (scope.roleCode !== OFFICER || !scope.sectionId) throw new ForbiddenException('Only an Officer can manage access for their own Section.');
    const assignment = await manager.getRepository(UserSectionAssignment).createQueryBuilder('assignment')
      .where('assignment.user_id = :userId AND assignment.section_id = :sectionId', { userId: scope.user.id, sectionId: scope.sectionId })
      .andWhere('assignment.end_date IS NULL AND assignment.is_responsible_officer = 1')
      .getOne();
    if (!assignment) throw new ForbiddenException('Only the active Responsible Officer of the owner Section can decide or revoke access.');
  }
  private validateReason(reason: string) {
    if (typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 500) throw new BadRequestException('Reason must be between 3 and 500 characters.');
  }
  private async getDocument(manager: EntityManager, id: number) {
    const doc = await manager.getRepository(Document).createQueryBuilder('document').where('document.id = :id', { id }).getOne();
    if (!doc) throw new NotFoundException('Document not found.');
    return doc;
  }
  private async getOwnerSectionId(manager: EntityManager, document: Document): Promise<number> {
    if (!document.case_file_id) throw new ForbiddenException('Document has no owning Case File.');
    const row = await manager.getRepository(CaseFile).createQueryBuilder('caseFile').setLock('pessimistic_write').select('caseFile.responsible_section_id','section_id').where('caseFile.id = :id',{id:document.case_file_id}).getRawOne();
    const id = Number(row?.section_id);
    if (!Number.isInteger(id) || id < 1) throw new ForbiddenException('Document has no active owner Section.');
    return id;
  }
  private async getActiveSection(manager: EntityManager, id: number): Promise<Section> {
    const section = await manager.getRepository(Section).findOne({ where: { id, is_active: true } });
    if (!section) throw new NotFoundException('Active Section not found.');
    return section;
  }
  private async getRequest(manager: EntityManager, id: number) {
    const request = await manager.getRepository(CrossSectionDocumentAccessRequest).createQueryBuilder('request').setLock('pessimistic_write').where('request.id = :id',{id}).getOne();
    if (!request) throw new NotFoundException('Access request not found.');
    return request;
  }
  private async notifyOwnerOfficers(manager: EntityManager, sectionId: number, requestId: number, type: string, title: string, message: string) {
    const rows = await manager.getRepository(UserSectionAssignment).createQueryBuilder('assignment').innerJoin('assignment.user','user').innerJoin('user.role','role')
      .select('user.id','user_id').where('assignment.section_id = :sectionId',{sectionId}).andWhere('assignment.end_date IS NULL').andWhere('user.isActive = :active',{active:true}).andWhere('role.code = :officer',{officer:OFFICER}).andWhere('assignment.is_responsible_officer = 1').getRawMany();
    for (const row of rows) await this.notify(manager, Number(row.user_id), type, title, message, `/documents?access_request=${requestId}`);
  }
  private async notify(manager: EntityManager, userId: number, type: string, title: string, message: string, path: string) {
    await manager.save(Notification, manager.create(Notification, { user_id: userId, event_type: type, title, message, target_path: path, is_read: false, read_at: null }));
  }
  private snapshot(request: CrossSectionDocumentAccessRequest) {
    return { request_id: request.id, document_id: request.document_id, department_id: request.department_id, owner_section_id: request.owner_section_id, requester_section_id: request.requester_section_id, requested_by: request.requested_by, status: request.status, duration_days: request.granted_days, expires_at: request.expires_at, renewal_of_id: request.renewal_of_id, reviewed_by: request.reviewed_by, reviewed_at: request.reviewed_at, revoked_by: request.revoked_by, revoked_at: request.revoked_at, reason: request.reason, decision_reason: request.decision_reason, revocation_reason: request.revocation_reason };
  }
}
