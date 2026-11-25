import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { getMetadataArgsStorage } from 'typeorm';

import {
  AssignmentRequestAction,
  AssignmentRequestType,
} from './assignment-request.enums';
import { AssignmentRequest } from './assignment-request.entity/assignment-request.entity';
import {
  toAssignmentRequestDetailedResponse,
  toAssignmentRequestResponse,
} from './assignment-request.mapper';
import { AssignmentRequestsService } from './assignment-requests.service';
import { AssignmentAndRoleHardening1795430000400 } from '../migrations/1795430000400-AssignmentAndRoleHardening';

describe('assignment request hardening', () => {
  describe('H5/F34 nullable subject user', () => {
    it('declares user_id as nullable in entity metadata', () => {
      const column = getMetadataArgsStorage().columns.find(
        (candidate) =>
          candidate.target === AssignmentRequest &&
          candidate.propertyName === 'user_id',
      );

      expect(column).toBeDefined();
      expect(column?.options.nullable).toBe(true);
    });

    it('maps a request without an account to user_id null', () => {
      const request = {
        id: 1,
        user_id: null,
        reason: 'external entry',
      } as unknown as AssignmentRequest;

      const response = toAssignmentRequestResponse(request);

      expect(response.user_id).toBeNull();
    });
  });

  describe('F13 approval evidence isolation', () => {
    it('omits approval_evidence from the generic response mapper', () => {
      const request = {
        id: 1,
        user_id: null,
        reason: 'external entry',
        approval_evidence: 'official letter',
      } as unknown as AssignmentRequest;

      const response = toAssignmentRequestResponse(request);

      expect(response).not.toHaveProperty('approval_evidence');
    });

    it('exposes approval_evidence only through the detailed mapper', () => {
      const request = {
        id: 1,
        user_id: null,
        reason: 'external entry',
        approval_evidence: 'official letter',
      } as unknown as AssignmentRequest;

      const response = toAssignmentRequestDetailedResponse(request);

      expect(response.approval_evidence).toBe('official letter');
    });

    it('rejects non-privileged roles on the evidence endpoint', async () => {
      const service = new AssignmentRequestsService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

      await expect(
        service.findEvidenceById(
          {
            userId: 1,
            roleCode: 'staff',
            departmentId: 1,
          },
          10,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('F39 pending duplicate guard', () => {
    it('locks the pending-request read and rejects an existing match', async () => {
      const queryBuilder = {
        setLock: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue({ id: 99 }),
      };
      const manager = {
        getRepository: jest.fn().mockReturnValue({
          createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
        }),
      };
      const service = new AssignmentRequestsService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

      await expect(
        (service as any).ensureNoDuplicatePending(manager, {
          requestType: AssignmentRequestType.DEPARTMENT_ASSIGNMENT,
          action: AssignmentRequestAction.ASSIGN,
          userId: 5,
          reason: 'transfer',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(queryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'request.user_id = :userId',
        { userId: 5 },
      );
    });

    it('uses the normalized external email when there is no account yet', async () => {
      const queryBuilder = {
        setLock: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      const manager = {
        getRepository: jest.fn().mockReturnValue({
          createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
        }),
      };
      const service = new AssignmentRequestsService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

      await (service as any).ensureNoDuplicatePending(manager, {
        requestType: AssignmentRequestType.DEPARTMENT_ASSIGNMENT,
        action: AssignmentRequestAction.ASSIGN,
        externalEmail: ' Officer@Example.COM ',
        reason: 'external entry',
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'request.external_officer_email = :externalEmail',
        { externalEmail: 'officer@example.com' },
      );
    });
  });

  describe('F40 UTC date-range validation', () => {
    it('rejects reversed request history ranges', () => {
      const service = new AssignmentRequestsService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );
      const queryBuilder = { andWhere: jest.fn().mockReturnThis() };

      expect(() =>
        (service as any).applyDateFilters(queryBuilder, {
          from_date: '2026-11-24',
          to_date: '2026-11-23',
        }),
      ).toThrow(BadRequestException);
    });
  });

  describe('scoped target and subject validation', () => {
    const buildService = () =>
      new AssignmentRequestsService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

    it('rejects a Staff member submitting a request for another user', async () => {
      const service = buildService();
      const actor = {
        userId: 5,
        roleCode: 'staff',
        departmentId: 6,
      };
      const actorUser = {
        id: 5,
        departmentId: 6,
        role: { code: 'staff' },
      } as any;
      const targetUser = {
        id: 4,
        departmentId: 6,
        role: { code: 'staff' },
      } as any;
      const resolved = {
        sourceDepartmentId: null,
        targetDepartmentId: null,
        sourceSectionId: null,
        targetSectionId: 1,
        assignmentId: null,
        mappingId: null,
        isResponsibleOfficer: null,
      };
      const input = {
        requestType: AssignmentRequestType.SECTION_ASSIGNMENT,
        action: AssignmentRequestAction.TRANSFER,
        userId: 4,
        targetSectionId: 1,
        reason: 'QA subject manipulation',
      } as any;

      await expect(
        (service as any).assertSubmissionScope(
          {} as any,
          actor,
          actorUser,
          targetUser,
          resolved,
          input,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects a Section request that also carries a Department target', async () => {
      const service = buildService();
      const targetUser = {
        id: 5,
        departmentId: 6,
        role: { code: 'staff' },
      } as any;

      await expect(
        (service as any).validateSubmission({} as any, targetUser, {
          requestType: AssignmentRequestType.SECTION_ASSIGNMENT,
          action: AssignmentRequestAction.ASSIGN,
          targetDepartmentId: 1,
          targetSectionId: 1,
          reason: 'QA department/section mismatch',
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a Section whose Department differs from the user', () => {
      const service = buildService();

      expect(() =>
        (service as any).validateSectionUser(
          { id: 5, departmentId: 1, role: { code: 'staff' } } as any,
          { id: 1, department_id: 6 } as any,
          false,
        ),
      ).toThrow(/same Department/);
    });
  });

  describe('F35 forward-only role description correction', () => {
    it('updates all five seeded codes idempotently without DDL', async () => {
      const migration = new AssignmentAndRoleHardening1795430000400();
      const queryRunner = { query: jest.fn().mockResolvedValue(undefined) };

      await migration.up(queryRunner as any);

      expect(queryRunner.query).toHaveBeenCalledTimes(5);
      for (const code of [
        'system_administrator',
        'executive_officer',
        'assistant_secretary',
        'officer',
        'staff',
      ]) {
        expect(queryRunner.query).toHaveBeenCalledWith(
          'UPDATE `roles` SET `description` = ? WHERE `code` = ?',
          [expect.any(String), code],
        );
      }

      queryRunner.query.mockClear();
      await migration.down(queryRunner as any);
      expect(queryRunner.query).not.toHaveBeenCalled();
    });
  });

  describe('external Officer provisioning during approval', () => {
    it('loads the freshly provisioned account without the active-user filter', async () => {
      const provisionedUser = {
        id: 42,
        isActive: false,
        role: { code: 'officer' },
      };
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: undefined,
        getOne: jest.fn().mockResolvedValue(provisionedUser),
      };
      const manager = {
        getRepository: jest.fn().mockReturnValue({
          createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
        }),
      };
      const service = new AssignmentRequestsService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

      const result = await (service as any).getProvisionedUserForApproval(
        manager,
        42,
      );

      expect(result).toBe(provisionedUser);
      expect(queryBuilder.leftJoinAndSelect).toHaveBeenCalledWith(
        'user.role',
        'role',
      );
      expect(queryBuilder.where).toHaveBeenCalledWith('user.id = :userId', {
        userId: 42,
      });
      expect(queryBuilder.andWhere).toBeUndefined();
    });
  });

  describe('same-department Officer self-transfer scope', () => {
    function buildService(): AssignmentRequestsService {
      return new AssignmentRequestsService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );
    }

    const actor = {
      userId: 20,
      roleCode: 'officer',
      departmentId: 6,
    };
    const actorUser = {
      id: 20,
      departmentId: 6,
      role: { code: 'officer' },
    };
    const resolved = {
      sourceDepartmentId: 6,
      targetDepartmentId: 6,
      sourceSectionId: 2,
      targetSectionId: 3,
      assignmentId: 16,
      mappingId: null,
      isResponsibleOfficer: false,
    };
    const input = {
      requestType: AssignmentRequestType.SECTION_ASSIGNMENT,
      action: AssignmentRequestAction.TRANSFER,
      userId: 20,
      targetSectionId: 3,
      assignmentId: 16,
      reason: 'DEV QA officer self-transfer',
    };

    it('allows an Officer to transfer their own same-Department Section assignment', async () => {
      const service = buildService();
      const manager = {
        getRepository: jest.fn().mockReturnValue({
          findOne: jest.fn(({ where }) =>
            Promise.resolve({ id: where.id, department_id: 6 }),
          ),
        }),
      };
      (service as any).findActiveSectionAssignment = jest
        .fn()
        .mockResolvedValue({ id: 16, section_id: 2 });

      await expect(
        (service as any).assertSubmissionScope(
          manager as any,
          actor,
          actorUser,
          actorUser,
          resolved,
          input,
        ),
      ).resolves.toBeUndefined();
    });

    it('still rejects an Officer request for another Officer', async () => {
      const service = buildService();
      (service as any).findActiveSectionAssignment = jest
        .fn()
        .mockResolvedValue({ id: 16, section_id: 2 });

      await expect(
        (service as any).assertSubmissionScope(
          {},
          actor,
          actorUser,
          {
            id: 21,
            departmentId: 6,
            role: { code: 'officer' },
          },
          resolved,
          input,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('still rejects a Staff request outside the Officer own Section', async () => {
      const service = buildService();
      (service as any).findActiveSectionAssignment = jest
        .fn()
        .mockResolvedValue({ id: 16, section_id: 2 });

      await expect(
        (service as any).assertSubmissionScope(
          {},
          actor,
          actorUser,
          {
            id: 16,
            departmentId: 6,
            role: { code: 'staff' },
          },
          { ...resolved, sourceSectionId: 3 },
          input,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
