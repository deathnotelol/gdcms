import { SecurityClassification } from '../security-classification.enum';
import { DocumentsService } from '../documents/documents.service';
import { DocumentAccessService } from './document-access.service';

const ADMIN_ACTOR = {
  userId: 1,
  roleCode: 'system_administrator',
  departmentId: null,
};
const EXECUTIVE_ACTOR = {
  userId: 9,
  roleCode: 'executive_officer',
  departmentId: null,
};
const OFFICER_ACTOR = {
  userId: 3,
  roleCode: 'officer',
  departmentId: 99,
};

const ADMIN_SCOPE: any = {
  user: { id: 1 },
  roleCode: 'system_administrator',
  departmentId: null,
  mappedDepartmentId: null,
  sectionId: null,
  unrestricted: true,
  topSecretCrossDepartment: false,
};
const EXECUTIVE_SCOPE: any = {
  user: { id: 9 },
  roleCode: 'executive_officer',
  departmentId: 99,
  mappedDepartmentId: null,
  sectionId: null,
  unrestricted: false,
  topSecretCrossDepartment: true,
};
const OFFICER_SCOPE: any = {
  user: { id: 3 },
  roleCode: 'officer',
  departmentId: 99,
  mappedDepartmentId: null,
  sectionId: 7,
  unrestricted: false,
  topSecretCrossDepartment: false,
};
const STAFF_SCOPE: any = {
  ...OFFICER_SCOPE,
  user: { id: 4 },
  roleCode: 'staff',
};

function makeDocument(classification: SecurityClassification): any {
  return {
    id: 1,
    document_number: 'GDCMS-DOC-2026-000001',
    title: 'Authorization fixture',
    classification,
    department_id: 99,
    section_id: null,
    created_by: 42,
    status: 'active',
    current_version_id: 21,
    case_id: null,
    case_file_id: null,
    incoming_letter_id: null,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function makeVersion(classification: SecurityClassification): any {
  return {
    id: 21,
    document_id: 1,
    version_number: 1,
    classification,
    storage_provider: 'local',
    storage_bucket: 'fixture',
    storage_path: 'fixture/path',
    storage_key: 'fixture-key',
    sha256_checksum: 'a'.repeat(64),
    mime_type: 'application/pdf',
    file_size: 10,
    original_filename: 'fixture.pdf',
    reason: 'Fixture version',
    notes: null,
    ocr_status: 'completed',
    ocr_extracted_text: 'Synthetic OCR text.',
    ocr_completed_at: new Date('2026-01-01T00:00:00.000Z'),
    ocr_error: null,
    is_source_of_truth: true,
    uploaded_by: 42,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function makeQueryBuilder(rows: any[] = []) {
  const qb: any = {};
  for (const method of [
    'andWhere',
    'leftJoin',
    'addSelect',
    'where',
    'orderBy',
    'addOrderBy',
    'skip',
    'take',
  ]) {
    qb[method] = jest.fn(() => qb);
  }
  qb.getOne = jest.fn().mockResolvedValue(rows[0] ?? null);
  qb.getMany = jest.fn().mockResolvedValue(rows);
  qb.getManyAndCount = jest.fn().mockResolvedValue([rows, rows.length]);
  return qb;
}

function buildHarness() {
  const repositories: any[] = Array.from({ length: 8 }, () => ({}));
  const manager: any = {};
  const dataSource: any = {
    manager,
    transaction: async (work: (entityManager: any) => Promise<any>) =>
      work(manager),
  };
  const access = new DocumentAccessService(
    ...(repositories as [any, any, any, any, any, any, any, any]),
    dataSource,
  );

  const documentRepository: any = { manager: dataSource.manager };
  const versionRepository: any = {};
  const letterRepository: any = {};
  const auditService: any = {
    createCritical: jest.fn().mockResolvedValue(undefined),
  };
  const file = {
    buffer: Buffer.from('synthetic fixture'),
    mimeType: 'application/pdf',
    filename: 'fixture.pdf',
    originalFilename: 'fixture.pdf',
    previewable: true,
  };
  const storage: any = {
    read: jest.fn().mockResolvedValue(file),
    attachmentHeader: jest.fn(() => 'attachment'),
    previewHeader: jest.fn(() => 'inline'),
  };

  const crossSectionAccess: any = {
    findActiveGrant: jest.fn().mockResolvedValue(null),
  };
  const service = new DocumentsService(
    documentRepository,
    versionRepository,
    letterRepository,
    access,
    auditService,
    dataSource,
    storage,
    {} as any,
    crossSectionAccess,
  );
  jest
    .spyOn(service as any, 'getCaseFileOwnerSectionId')
    .mockResolvedValue(7);

  return { service, access, auditService, storage, dataSource, crossSectionAccess };
}

describe('DocumentsService read classification (admin vs executive)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resolves admin and executive scopes with distinct Top Secret policy flags', async () => {
    const { access } = buildHarness();
    jest.spyOn(access as any, 'getActiveUser').mockImplementation(
      async (_manager: any, userId: number) => ({
        id: userId,
        role: {
          code:
            userId === 1 ? 'system_administrator' : 'executive_officer',
        },
        departmentId: null,
      }),
    );

    const admin = await access.resolveScope(ADMIN_ACTOR);
    const executive = await access.resolveScope(EXECUTIVE_ACTOR);

    expect(admin).toMatchObject({
      unrestricted: true,
      topSecretCrossDepartment: false,
    });
    expect(executive).toMatchObject({
      unrestricted: false,
      topSecretCrossDepartment: true,
    });
  });

  it('excludes top_secret documents from admin list queries but allows executive Top Secret search', async () => {
    const { access } = buildHarness();
    const adminQuery = makeQueryBuilder();
    const executiveQuery = makeQueryBuilder();

    await access.applyScopeFilters(
      adminQuery,
      ADMIN_SCOPE,
      {},
      {
        alias: 'document',
        assigneeColumn: 'created_by',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );
    await access.applyScopeFilters(
      executiveQuery,
      EXECUTIVE_SCOPE,
      { classification: SecurityClassification.TOP_SECRET },
      {
        alias: 'document',
        assigneeColumn: 'created_by',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );

    expect(adminQuery.andWhere).toHaveBeenCalledWith(
      'document.classification <> :adminExcludedClassification',
      expect.objectContaining({
        adminExcludedClassification: SecurityClassification.TOP_SECRET,
      }),
    );
    expect(executiveQuery.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('classification = :executiveTopSecret'),
      expect.objectContaining({
        executiveTopSecret: SecurityClassification.TOP_SECRET,
      }),
    );
    await expect(
      access.applyScopeFilters(
        makeQueryBuilder(),
        ADMIN_SCOPE,
        { classification: SecurityClassification.TOP_SECRET },
        {
          alias: 'document',
          assigneeColumn: 'created_by',
          allowExecutiveTopSecretAcrossDepartments: true,
        },
      ),
    ).rejects.toThrow(/cannot view top_secret/i);
  });

  it('denies admin a Top Secret detail document and returns it to executive', async () => {
    const { service, access } = buildHarness();
    const adminQuery = makeQueryBuilder([makeDocument(SecurityClassification.TOP_SECRET)]);
    const executiveQuery = makeQueryBuilder([
      makeDocument(SecurityClassification.TOP_SECRET),
    ]);
    const versionQuery = makeQueryBuilder([makeVersion(SecurityClassification.TOP_SECRET)]);
    jest
      .spyOn(service as any, 'buildDocumentQuery')
      .mockImplementation(() => adminQuery);
    jest
      .spyOn(service as any, 'buildVersionQuery')
      .mockImplementation(() => versionQuery);
    jest.spyOn(access, 'resolveScope').mockResolvedValue(ADMIN_SCOPE);

    await expect(
      (service as any).loadDetail({}, ADMIN_SCOPE, 1),
    ).rejects.toThrow(/cannot view top_secret/i);
    expect(adminQuery.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('document.classification <>'),
      expect.anything(),
    );

    jest
      .spyOn(service as any, 'buildDocumentQuery')
      .mockImplementation(() => executiveQuery);

    const detail = await (service as any).loadDetail(
      {},
      EXECUTIVE_SCOPE,
      1,
    );

    expect(detail.id).toBe(1);
    expect(executiveQuery.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('document.classification <>'),
      expect.anything(),
    );
    expect(executiveQuery.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('currentVersion.classification <>'),
      expect.anything(),
    );
  });

  it('filters Top Secret versions and OCR metadata from admin but not executive', async () => {
    const { service, access } = buildHarness();
    const adminQuery = makeQueryBuilder();
    const executiveQuery = makeQueryBuilder();
    const document = makeDocument(SecurityClassification.INTERNAL);

    jest.spyOn(service as any, 'getDocumentById').mockResolvedValue(document);
    jest
      .spyOn(access, 'resolveScope')
      .mockImplementation(async (actor: any) =>
        actor.roleCode === 'system_administrator' ? ADMIN_SCOPE : EXECUTIVE_SCOPE,
      );
    jest
      .spyOn(service as any, 'buildVersionQuery')
      .mockImplementation(() => adminQuery);

    await service.findVersions(ADMIN_ACTOR, 1, {});

    expect(adminQuery.andWhere).toHaveBeenCalledWith(
      'version.classification <> :excludedVersionClassification',
      expect.objectContaining({
        excludedVersionClassification: SecurityClassification.TOP_SECRET,
      }),
    );
    expect((service as any).versionSelect('version')).toContain(
      'version.ocr_extracted_text',
    );

    jest
      .spyOn(service as any, 'buildVersionQuery')
      .mockImplementation(() => executiveQuery);

    await service.findVersions(EXECUTIVE_ACTOR, 1, {});

    expect(executiveQuery.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('version.classification <>'),
      expect.anything(),
    );
  });

  it('denies Top Secret documents and versions to Officers and Staff', async () => {
    const { access, service } = buildHarness();

    for (const scope of [OFFICER_SCOPE, STAFF_SCOPE]) {
      expect(
        access.canViewClassification(
          scope,
          SecurityClassification.TOP_SECRET,
          99,
        ),
      ).toBe(false);

      expect(() =>
        access.assertReadScope(
          makeDocument(SecurityClassification.TOP_SECRET),
          scope,
        ),
      ).toThrow(/not permitted to view top_secret/i);

      const documentQuery = makeQueryBuilder();
      await access.applyScopeFilters(
        documentQuery,
        scope,
        {},
        { alias: 'document' },
      );
      expect(documentQuery.andWhere).toHaveBeenCalledWith(
        'document.classification <> :excludedTopSecretClassification',
        expect.objectContaining({
          excludedTopSecretClassification: SecurityClassification.TOP_SECRET,
        }),
      );

      const versionQuery = makeQueryBuilder();
      (service as any).applyVersionVisibilityFilter(
        versionQuery,
        scope,
        'document.department_id',
      );
      expect(versionQuery.andWhere).toHaveBeenCalledWith(
        'version.classification <> :excludedVersionClassification',
        expect.objectContaining({
          excludedVersionClassification: SecurityClassification.TOP_SECRET,
        }),
      );
    }
  });

  it('blocks an Officer from previewing a Top Secret document before reading stored bytes', async () => {
    const { service, access, storage } = buildHarness();
    jest.spyOn(access, 'resolveScope').mockResolvedValue(OFFICER_SCOPE);
    jest
      .spyOn(service as any, 'getDocumentById')
      .mockResolvedValue(makeDocument(SecurityClassification.TOP_SECRET));
    jest
      .spyOn(service as any, 'getVersionById')
      .mockResolvedValue(makeVersion(SecurityClassification.TOP_SECRET));

    await expect(
      service.accessFile(OFFICER_ACTOR, 1, null, undefined, 'preview'),
    ).rejects.toThrow(/not permitted to view top_secret/i);

    expect(storage.read).not.toHaveBeenCalled();
  });

  it('allows an Officer from another Section to preview only with an active grant', async () => {
    const { service, access, storage, auditService, crossSectionAccess } = buildHarness();
    const grant = {
      id: 81,
      reviewed_by: 12,
      granted_days: 14,
      expires_at: new Date(Date.now() + 86400000),
    };
    crossSectionAccess.findActiveGrant.mockResolvedValue(grant);
    jest.spyOn(access, 'resolveScope').mockResolvedValue(OFFICER_SCOPE);
    jest.spyOn(service as any, 'getDocumentById').mockResolvedValue({
      ...makeDocument(SecurityClassification.RESTRICTED),
      case_file_id: 40,
    });
    jest.spyOn(service as any, 'getVersionById').mockResolvedValue(
      makeVersion(SecurityClassification.RESTRICTED),
    );
    jest.spyOn(service as any, 'getCaseFileOwnerSectionId').mockResolvedValue(8);

    const result = await service.accessFile(
      OFFICER_ACTOR, 1, null, undefined, 'preview',
    );

    expect(result.documentId).toBe(1);
    expect(crossSectionAccess.findActiveGrant).toHaveBeenCalledWith(
      expect.anything(), 1, OFFICER_SCOPE.user.id, 8,
    );
    expect(storage.read).toHaveBeenCalledTimes(1);
    expect(auditService.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({
        new_values: expect.objectContaining({
          cross_section_access_request_id: 81,
          cross_section_access_approved_by: 12,
          cross_section_access_duration_days: 14,
        }),
      }),
      expect.anything(),
    );
  });

  it('does not allow a cross-Section grant to bypass Top Secret restrictions', async () => {
    const { service, access, storage, crossSectionAccess } = buildHarness();
    crossSectionAccess.findActiveGrant.mockResolvedValue({
      id: 82,
      reviewed_by: 12,
      granted_days: 30,
      expires_at: new Date(Date.now() + 86400000),
    });
    jest.spyOn(access, 'resolveScope').mockResolvedValue(OFFICER_SCOPE);
    jest.spyOn(service as any, 'getDocumentById').mockResolvedValue({
      ...makeDocument(SecurityClassification.TOP_SECRET),
      case_file_id: 40,
    });
    jest.spyOn(service as any, 'getVersionById').mockResolvedValue(
      makeVersion(SecurityClassification.TOP_SECRET),
    );
    jest.spyOn(service as any, 'getCaseFileOwnerSectionId').mockResolvedValue(8);

    await expect(
      service.accessFile(OFFICER_ACTOR, 1, null, undefined, 'preview'),
    ).rejects.toThrow(/not permitted to view top_secret/i);
    expect(crossSectionAccess.findActiveGrant).not.toHaveBeenCalled();
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('denies cross-Section preview when no active grant exists', async () => {
    const { service, access, storage, crossSectionAccess } = buildHarness();
    crossSectionAccess.findActiveGrant.mockResolvedValue(null);
    jest.spyOn(access, 'resolveScope').mockResolvedValue(OFFICER_SCOPE);
    jest.spyOn(service as any, 'getDocumentById').mockResolvedValue({
      ...makeDocument(SecurityClassification.RESTRICTED),
      case_file_id: 40,
    });
    jest.spyOn(service as any, 'getVersionById').mockResolvedValue(
      makeVersion(SecurityClassification.RESTRICTED),
    );
    jest.spyOn(service as any, 'getCaseFileOwnerSectionId').mockResolvedValue(8);

    await expect(
      service.accessFile(OFFICER_ACTOR, 1, null, undefined, 'preview'),
    ).rejects.toThrow(/no active cross-section access grant/i);
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('allows executive Top Secret preview and denies executive download', async () => {
    const { service, access, storage } = buildHarness();
    const document = makeDocument(SecurityClassification.TOP_SECRET);
    const version = makeVersion(SecurityClassification.TOP_SECRET);
    jest.spyOn(access, 'resolveScope').mockResolvedValue(EXECUTIVE_SCOPE);
    jest.spyOn(service as any, 'getDocumentById').mockResolvedValue(document);
    jest.spyOn(service as any, 'getVersionById').mockResolvedValue(version);

    const preview = await service.accessFile(
      EXECUTIVE_ACTOR,
      1,
      null,
      undefined,
      'preview',
    );

    expect(preview.documentId).toBe(1);
    expect(storage.read).toHaveBeenCalledTimes(1);
    expect(storage.previewHeader).toHaveBeenCalled();

    await expect(
      service.accessFile(
        EXECUTIVE_ACTOR,
        1,
        null,
        'Authorized oversight download',
        'download',
      ),
    ).rejects.toThrow(/cannot perform routine/i);
    expect(storage.read).toHaveBeenCalledTimes(1);
  });

  it('denies admin Top Secret preview and enforces version classification independently', async () => {
    const { service, access, storage } = buildHarness();
    const internalDocument = makeDocument(SecurityClassification.INTERNAL);
    const topSecretVersion = makeVersion(SecurityClassification.TOP_SECRET);
    jest
      .spyOn(access, 'resolveScope')
      .mockImplementation(async (actor: any) =>
        actor.roleCode === 'system_administrator' ? ADMIN_SCOPE : EXECUTIVE_SCOPE,
      );
    jest
      .spyOn(service as any, 'getDocumentById')
      .mockResolvedValue(internalDocument);
    jest
      .spyOn(service as any, 'getVersionById')
      .mockResolvedValue(topSecretVersion);

    await expect(
      service.accessFile(
        ADMIN_ACTOR,
        1,
        null,
        undefined,
        'preview',
      ),
    ).rejects.toThrow(/cannot view top_secret/i);
    expect(storage.read).not.toHaveBeenCalled();

    const executivePreview = await service.accessFile(
      EXECUTIVE_ACTOR,
      1,
      null,
      undefined,
      'preview',
    );

    expect(executivePreview.documentId).toBe(1);
    expect(storage.read).toHaveBeenCalledTimes(1);
  });
});
