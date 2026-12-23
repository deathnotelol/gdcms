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

  it('allows only the Assistant Secretary role through the classification request decision gate', () => {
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
      (service as any).assertClassificationRequestDecisionRole({
        roleCode: 'assistant_secretary',
      }),
    ).not.toThrow();

    for (const roleCode of ['officer', 'staff', 'system_administrator', 'executive_officer']) {
      expect(() =>
        (service as any).assertClassificationRequestDecisionRole({ roleCode }),
      ).toThrow(ForbiddenException);
    }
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
