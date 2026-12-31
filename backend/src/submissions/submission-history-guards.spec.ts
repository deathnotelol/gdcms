import { ConflictException, ForbiddenException } from '@nestjs/common';

import { Submission } from './submission.entity/submission.entity';
import { SubmissionRoutingHistory } from './submission.entity/submission-routing-history.entity/submission-routing-history.entity';
import { SubmissionStatusHistory } from './submission.entity/submission-status-history.entity/submission-status-history.entity';
import {
  HISTORICAL_SUBMISSION_STATUSES,
  isHistoricalSubmission,
} from './submission-history.rules';
import { SubmissionStatus, SubmissionType } from './submission.enums';
import { SubmissionsService } from './submissions.service';

function buildSubmission(status: SubmissionStatus): Submission {
  const submission = Object.assign(new Submission(), {
    id: 4,
    submission_number: 'SUB-0004',
    title: 'Original title',
    description: null,
    notes: null,
    submission_type: SubmissionType.GENERAL,
    status,
    classification: 'internal' as any,
    requested_classification: null,
    source_document_version_id: null,
    case_id: null,
    case_file_id: null,
    document_id: null,
    parent_submission_id: 4,
    supersedes_submission_id: null,
    sequence_no: 1,
    version_number: 1,
    department_id: 2,
    section_id: null,
    created_by: 1,
    assigned_to_id: 9,
    reason: 'initial submission',
    submitted_at: null,
    in_review_at: null,
    decided_at: null,
    decision_reason: null,
    decision_notes: null,
    archived_by: null,
    archived_at: null,
    last_actor_id: 1,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
  });

  submission.captureSubmissionState();
  return submission;
}

describe('Submission history protection (F17)', () => {
  it('marks only prior RETURNED versions as historical', () => {
    expect(HISTORICAL_SUBMISSION_STATUSES).toEqual([SubmissionStatus.RETURNED]);
    expect(isHistoricalSubmission({ status: SubmissionStatus.RETURNED })).toBe(
      true,
    );
    expect(isHistoricalSubmission({ status: SubmissionStatus.SUBMITTED })).toBe(
      false,
    );
  });

  it('allows live status and routing transitions without rewriting identity', () => {
    const submission = buildSubmission(SubmissionStatus.SUBMITTED);
    submission.status = SubmissionStatus.IN_REVIEW;
    submission.in_review_at = new Date('2026-01-02T00:00:00.000Z');
    submission.department_id = 3;
    submission.section_id = 5;
    submission.assigned_to_id = 10;
    submission.last_actor_id = 10;

    expect(() => submission.assertSubmissionNotRewritten()).not.toThrow();
  });

  it('allows archive restore to transition an archived record back', () => {
    const submission = buildSubmission(SubmissionStatus.ARCHIVED);
    submission.status = SubmissionStatus.APPROVED;
    submission.archived_by = null;
    submission.archived_at = null;

    expect(() => submission.assertSubmissionNotRewritten()).not.toThrow();
  });

  it('rejects in-place mutation of a prior version', () => {
    const submission = buildSubmission(SubmissionStatus.RETURNED);
    submission.notes = 'attempted in-place edit';

    expect(() => submission.assertSubmissionNotRewritten()).toThrow(
      /Historical submission versions/i,
    );
  });

  it('rejects changes to immutable identity and to post-draft content', () => {
    const identity = buildSubmission(SubmissionStatus.SUBMITTED);
    identity.version_number = 2;
    expect(() => identity.assertSubmissionNotRewritten()).toThrow(/identity/i);

    const content = buildSubmission(SubmissionStatus.IN_REVIEW);
    content.title = 'rewritten title';
    expect(() => content.assertSubmissionNotRewritten()).toThrow(/draft/i);
  });

  it('rejects all removals of submission rows', () => {
    expect(() =>
      buildSubmission(SubmissionStatus.DRAFT).assertNotRemoved(),
    ).toThrow(/cannot be removed/i);
  });

  it('keeps status and routing history append-only', () => {
    const statusHistory = new SubmissionStatusHistory();
    const routingHistory = new SubmissionRoutingHistory();

    expect(() => statusHistory.rejectAppendOnlyUpdate()).toThrow(
      /append-only/i,
    );
    expect(() => statusHistory.rejectAppendOnlyRemove()).toThrow(
      /append-only/i,
    );
    expect(() => routingHistory.rejectAppendOnlyUpdate()).toThrow(
      /append-only/i,
    );
    expect(() => routingHistory.rejectAppendOnlyRemove()).toThrow(
      /append-only/i,
    );
  });

  it('freezes the requested classification and source Document version on a classification request', () => {
    const submission = buildSubmission(SubmissionStatus.IN_REVIEW);
    submission.requested_classification = 'top_secret' as any;
    submission.source_document_version_id = 77;
    submission.captureSubmissionState();

    submission.requested_classification = 'secret' as any;
    expect(() => submission.assertSubmissionNotRewritten()).toThrow(/identity/i);

    const versionSnapshot = buildSubmission(SubmissionStatus.IN_REVIEW);
    versionSnapshot.requested_classification = 'top_secret' as any;
    versionSnapshot.source_document_version_id = 77;
    versionSnapshot.captureSubmissionState();
    versionSnapshot.source_document_version_id = 78;
    expect(() => versionSnapshot.assertSubmissionNotRewritten()).toThrow(/identity/i);
  });

  it('allows only Officers and Staff to submit Document classification requests', () => {
    const service = new SubmissionsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    for (const roleCode of ['officer', 'staff']) {
      expect(() =>
        (service as any).assertClassificationRequestSubmitterRole({ roleCode }),
      ).not.toThrow();
    }

    for (const roleCode of ['assistant_secretary', 'executive_officer', 'system_administrator']) {
      expect(() =>
        (service as any).assertClassificationRequestSubmitterRole({ roleCode }),
      ).toThrow(ForbiddenException);
    }
  });

  it('routes ordinary classification decisions to Officers and Top Secret decisions to the Assistant Secretary', () => {
    const service = new SubmissionsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    expect(() =>
      (service as any).assertClassificationRequestDecisionRole(
        { roleCode: 'officer' },
        'restricted',
      ),
    ).not.toThrow();
    expect(() =>
      (service as any).assertClassificationRequestDecisionRole(
        { roleCode: 'assistant_secretary' },
        'top_secret',
      ),
    ).not.toThrow();

    expect(() =>
      (service as any).assertClassificationRequestDecisionRole(
        { roleCode: 'assistant_secretary' },
        'restricted',
      ),
    ).toThrow(ForbiddenException);
    for (const roleCode of ['officer', 'staff', 'system_administrator', 'executive_officer']) {
      expect(() =>
        (service as any).assertClassificationRequestDecisionRole(
          { roleCode },
          'top_secret',
        ),
      ).toThrow(ForbiddenException);
    }
  });
  it('uses the mapped Department as the Assistant Secretary submission read scope', () => {
    const service = new SubmissionsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    const normalized = (service as any).submissionQueryScope({
      roleCode: 'assistant_secretary',
      departmentId: 2,
      mappedDepartmentId: 6,
    });
    expect(normalized.departmentId).toBe(6);
    expect(normalized.mappedDepartmentId).toBe(6);

    const officerScope = {
      roleCode: 'officer',
      departmentId: 2,
      mappedDepartmentId: null,
    };
    expect((service as any).submissionQueryScope(officerScope)).toBe(officerScope);
  });

  it('filters pending Top Secret requests from Executive Officers and all Top Secret requests from System Administrators', () => {
    const service = new SubmissionsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const adminQuery = { andWhere: jest.fn() };
    const executiveQuery = { andWhere: jest.fn() };
    const assistantQuery = { andWhere: jest.fn() };

    (service as any).applyClassificationRequestVisibility(adminQuery, {
      roleCode: 'system_administrator',
    });
    (service as any).applyClassificationRequestVisibility(executiveQuery, {
      roleCode: 'executive_officer',
    });
    (service as any).applyClassificationRequestVisibility(assistantQuery, {
      roleCode: 'assistant_secretary',
    });

    expect(adminQuery.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('requested_classification IS NULL'),
      { adminHiddenRequestClassification: 'top_secret' },
    );
    expect(executiveQuery.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('executiveApprovedStatus'),
      {
        executivePendingClassification: 'top_secret',
        executiveApprovedStatus: SubmissionStatus.APPROVED,
      },
    );
    expect(assistantQuery.andWhere).not.toHaveBeenCalled();
  });

  it('denies System Administrator access and pending Executive Officer access to Top Secret classification requests', () => {
    const access = {
      assertReadScope: jest.fn(),
      assertViewClassification: jest.fn(),
    };
    const service = new SubmissionsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      access as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const request = buildSubmission(SubmissionStatus.IN_REVIEW);
    request.requested_classification = 'top_secret' as any;

    expect(() =>
      (service as any).assertSubmissionReadScope(request, {
        roleCode: 'system_administrator',
      }),
    ).toThrow(ForbiddenException);

    expect(() =>
      (service as any).assertSubmissionReadScope(request, {
        roleCode: 'executive_officer',
      }),
    ).toThrow(ForbiddenException);

    request.status = SubmissionStatus.APPROVED;
    expect(() =>
      (service as any).assertSubmissionReadScope(request, {
        roleCode: 'executive_officer',
      }),
    ).not.toThrow();
    expect(access.assertViewClassification).toHaveBeenCalledWith(
      expect.anything(),
      'top_secret',
      request.department_id,
    );
  });

  it('blocks the service from modifying a historical version', () => {
    const service = new SubmissionsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    expect(() =>
      (service as any).assertSubmissionNotHistorical(
        buildSubmission(SubmissionStatus.RETURNED),
      ),
    ).toThrow(ConflictException);
    expect(() =>
      (service as any).assertSubmissionNotHistorical(
        buildSubmission(SubmissionStatus.DRAFT),
      ),
    ).not.toThrow();
  });
});
