import type { BadgeVariant } from '../components/ui';
import { localizeMap, t } from './i18n';
import type {
  SubmissionLineageSummary,
  SubmissionStatus,
  SubmissionType,
} from '../types/submissions';

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> =
  localizeMap({
    draft: 'မူကြမ်း',
    submitted: 'တင်သွင်းပြီး',
    in_review: 'ပြန်လည်သုံးသပ်နေသည်',
    returned: 'ပြန်လွှဲထားသည်',
    approved: 'အတည်ပြုပြီး',
    rejected: 'ငြင်းပယ်ပြီး',
    archived: 'မော်ကွန်းတင်ပြီး',
    cancelled: 'ပယ်ဖျက်ပြီး',
  });

export const SUBMISSION_STATUS_VARIANTS: Record<SubmissionStatus, BadgeVariant> =
  {
    draft: 'neutral',
    submitted: 'brand',
    in_review: 'info',
    returned: 'warning',
    approved: 'success',
    rejected: 'danger',
    archived: 'neutral',
    cancelled: 'neutral',
  };

export const SUBMISSION_TYPE_LABELS: Record<SubmissionType, string> = localizeMap(
  {
    case: 'အမှု',
    case_file: 'အမှုဖိုင်',
    document: 'စာရွက်စာတမ်း',
    general: 'ယေဘုယျ',
  },
);

export function submissionStatusLabel(status: SubmissionStatus): string {
  return SUBMISSION_STATUS_LABELS[status] ?? status;
}

export function submissionStatusVariant(status: SubmissionStatus): BadgeVariant {
  return SUBMISSION_STATUS_VARIANTS[status] ?? 'neutral';
}

export function submissionTypeLabel(type: SubmissionType): string {
  return SUBMISSION_TYPE_LABELS[type] ?? type;
}

/** Advisory UX only; the backend remains authoritative for every action. */
export function canManageSubmissionWorkflow(
  roleCode: string | null | undefined,
): boolean {
  return (
    roleCode === 'staff' ||
    roleCode === 'officer' ||
    roleCode === 'assistant_secretary'
  );
}

/** Decision actions are surfaced only to officer/assistant-secretary roles. */
export function canReviewSubmission(
  roleCode: string | null | undefined,
): boolean {
  return roleCode === 'officer' || roleCode === 'assistant_secretary';
}

export function submissionLineageLabel(
  summary: SubmissionLineageSummary | null | undefined,
): string {
  if (!summary) {
    return t('မရှိပါ');
  }
  return `${summary.submission_number} · v${summary.version_number} · ${submissionStatusLabel(summary.status)}`;
}
