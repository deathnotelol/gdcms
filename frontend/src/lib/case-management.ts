import type { BadgeVariant } from '../components/ui';
import { COPY, localizeMap, t } from './i18n';
import { formatRoleLabel } from './navigation';
import type {
  CaseFileStatus,
  CaseFileWorkflowHints,
  CasePriority,
  CaseRecord,
  CaseStatus,
  SafeCaseDepartment,
  SafeCaseSection,
  SafeCaseSummary,
  SafeCaseTypeSummary,
  SafeCaseUser,
} from '../types/case-management';
import type { SecurityClassification } from '../types/documents';

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = localizeMap({
  open: 'အမှုတွဲဖွင့်ပြီး',
  in_progress: 'လုပ်ဆောင်နေသည်',
  on_hold: 'ရပ်ဆိုင်းထားသည်',
  closed: 'ပိတ်သိမ်းပြီး',
  reopened: 'ပြန်လည်ဖွင့်ပြီး',
  cancelled: 'ပယ်ဖျက်ပြီး',
});

export const CASE_PRIORITY_LABELS: Record<CasePriority, string> = localizeMap({
  low: 'ရိုးရိုး',
  medium: 'အရေးကြီး',
  high: 'အမြန်',
  urgent: 'ချက်ချင်း',
});

export const CASE_FILE_STATUS_LABELS: Record<CaseFileStatus, string> = localizeMap({
  draft: 'မူကြမ်း',
  in_progress: 'လုပ်ဆောင်နေသည်',
  pending: 'ဆိုင်းငံ့ထားသည်',
  pending_external: 'ပြင်ပမှ အကြောင်းပြန်မှုစောင့်ဆိုင်းနေသည်',
  completed: 'ဆောင်ရွက်ပြီး',
  closed: 'ပိတ်သိမ်းပြီး',
  reopened: 'ပြန်လည်ဖွင့်လှစ်ပြီး',
  archived: 'မှတ်တမ်းအတွင်း သိမ်းဆည်းပြီး',
  active: 'အသက်ဝင်',
});

const STATUS_VARIANTS: Record<CaseStatus, BadgeVariant> = {
  open: 'info',
  in_progress: 'brand',
  on_hold: 'warning',
  closed: 'success',
  reopened: 'accent',
  cancelled: 'danger',
};

const PRIORITY_VARIANTS: Record<CasePriority, BadgeVariant> = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
};

const CLASSIFICATION_VARIANTS: Record<SecurityClassification, BadgeVariant> = {
  unclassified: 'neutral',
  public: 'info',
  internal: 'brand',
  restricted: 'warning',
  confidential: 'warning',
  secret: 'danger',
  top_secret: 'danger',
};

const FILE_STATUS_VARIANTS: Record<CaseFileStatus, BadgeVariant> = {
  draft: 'neutral',
  in_progress: 'brand',
  pending: 'warning',
  pending_external: 'warning',
  completed: 'success',
  closed: 'success',
  reopened: 'accent',
  archived: 'neutral',
  active: 'success',
};

/** Mirrors CASE_TRANSITIONS in case-management.service.ts. */
const CASE_TRANSITIONS: Record<CaseStatus, readonly CaseStatus[]> = {
  open: ['in_progress', 'on_hold', 'closed', 'cancelled'],
  in_progress: ['on_hold', 'closed', 'cancelled'],
  on_hold: ['in_progress', 'closed', 'cancelled'],
  closed: ['reopened'],
  reopened: ['in_progress', 'on_hold', 'closed', 'cancelled'],
  cancelled: [],
};

export function caseStatusVariant(status: CaseStatus): BadgeVariant {
  return STATUS_VARIANTS[status] ?? 'neutral';
}

export function casePriorityVariant(priority: CasePriority): BadgeVariant {
  return PRIORITY_VARIANTS[priority] ?? 'neutral';
}

export function caseClassificationVariant(
  classification: SecurityClassification | null | undefined,
): BadgeVariant {
  return classification
    ? CLASSIFICATION_VARIANTS[classification] ?? 'neutral'
    : 'neutral';
}

export function caseFileStatusVariant(status: CaseFileStatus): BadgeVariant {
  return FILE_STATUS_VARIANTS[status] ?? 'neutral';
}

export function caseStatusLabel(status: CaseStatus | null | undefined): string {
  return status ? CASE_STATUS_LABELS[status] ?? status : COPY.unknown;
}

export function casePriorityLabel(
  priority: CasePriority | null | undefined,
): string {
  return priority ? CASE_PRIORITY_LABELS[priority] ?? priority : COPY.unknown;
}

export function caseFileStatusLabel(
  status: CaseFileStatus | null | undefined,
): string {
  return status ? CASE_FILE_STATUS_LABELS[status] ?? status : COPY.unknown;
}

export function transitionTargets(
  status: CaseStatus,
): readonly CaseStatus[] {
  return CASE_TRANSITIONS[status] ?? [];
}

export function isTerminalCaseStatus(status: CaseStatus): boolean {
  return transitionTargets(status).length === 0;
}

/** Closed and cancelled cases reject Case content assignments and mutations. */
export function isCaseStatusMutable(status: CaseStatus): boolean {
  return status !== 'closed' && status !== 'cancelled';
}

/** Closed cases cannot be edited or reassigned, but can be reopened. */
export function isCaseMutable(record: CaseRecord): boolean {
  return isCaseStatusMutable(record.status);
}

/**
 * Case File metadata/status remain available under a Closed Case. Only a
 * Cancelled Case blocks Case File creation and Case File changes. This mirrors
 * the approved lifecycle rules; the server still makes the final decision.
 */
export function canMutateCaseFileUnderCase(status: CaseStatus): boolean {
  return status !== 'cancelled';
}

export function canManageCases(roleCode: string | null | undefined): boolean {
  return roleCode === 'assistant_secretary' || roleCode === 'officer';
}

/** Explains the server-enforced Case read scope for each GDCMS role. */
export function caseListScopeDescription(
  roleCode: string | null | undefined,
): string {
  switch (roleCode) {
    case 'system_administrator':
      return t('စနစ်စီမံခန့်ခွဲသူသည် Top Secret အမှုများမှအပ အမှုမှတ်တမ်းများကို ဌာနအားလုံးတွင် ကြည့်ရှုနိုင်ပါသည်။');
    case 'executive_officer':
      return t('အမှုမှတ်တမ်းများကို ဌာနအားလုံးတွင် ကြည့်ရှုနိုင်ပြီး Top Secret အပါအဝင် လျှို့ဝှက်အဆင့်များကို ခွင့်ပြုချက်အတိုင်းသာ ကြည့်ရှုနိုင်ပါသည်။');
    case 'assistant_secretary':
      return t('မိမိတာဝန်ယူထားသော ဌာနအတွင်းရှိ အမှုများကို ကြည့်ရှုနိုင်ပြီး Top Secret အမှုများအတွက် သက်ဆိုင်ရာခွင့်ပြုချက်ကို စစ်ဆေးပါသည်။');
    case 'officer':
      return t('မိမိဌာန၏ တာဝန်ကျ Section အတွင်းရှိ သို့မဟုတ် မိမိထံ တာဝန်ပေးအပ်ထားသော အမှုများကိုသာ ကြည့်ရှုနိုင်ပါသည်။');
    case 'staff':
      return t('မိမိထံ တာဝန်ပေးအပ်ထားသော အမှုများကိုသာ ကြည့်ရှုနိုင်ပါသည်။');
    default:
      return t('ဝင်ရောက်ခွင့်နှင့် လုပ်ငန်းစဉ်စည်းမျဉ်းများအလိုက် အမှုများကို ဆာဗာက စစ်ထုတ်ပြသပါသည်။');
  }
}

/** Mirrors the backend Case Type mutation roles; the server remains authoritative. */
export function canManageCaseTypes(
  roleCode: string | null | undefined,
): boolean {
  return roleCode === 'system_administrator' || roleCode === 'officer';
}

/** Case-file status changes use the same backend manager-role set. */
export function canManageCaseFiles(
  roleCode: string | null | undefined,
): boolean {
  return canManageCases(roleCode);
}

/** Mirrors backend routine-mutation roles for Case File creation. */
export function canCreateCaseFiles(
  roleCode: string | null | undefined,
): boolean {
  return (
    roleCode === 'assistant_secretary' ||
    roleCode === 'officer' ||
    roleCode === 'staff'
  );
}

export function canUpdateCaseFile(
  record: { created_by: number } | null | undefined,
  roleCode: string | null | undefined,
  userId: number | undefined,
): boolean {
  if (!record || !canCreateCaseFiles(roleCode)) {
    return false;
  }
  return canManageCases(roleCode) || record.created_by === userId;
}

/**
 * Status-level fallbacks for responses that predate `workflow` hints. The API
 * hints are preferred; these mirrors are advisory only and never authorize a
 * mutation. Keep them aligned with `case-management.workflow-rules.ts`.
 */
const CASE_FILE_APPROVAL_STATUSES_FALLBACK: readonly CaseFileStatus[] = [
  'completed',
  'closed',
  'reopened',
  'archived',
  'active',
];

const CASE_FILE_METADATA_MUTABLE_STATUSES_FALLBACK: readonly CaseFileStatus[] = [
  'active',
  'draft',
  'in_progress',
  'pending',
  'pending_external',
  'reopened',
];

const CASE_FILE_TRANSITIONS_FALLBACK: Record<
  CaseFileStatus,
  readonly CaseFileStatus[]
> = {
  active: ['archived', 'draft', 'in_progress', 'pending', 'pending_external', 'completed', 'closed'],
  draft: ['in_progress', 'pending', 'pending_external', 'completed', 'closed', 'archived'],
  in_progress: ['draft', 'pending', 'pending_external', 'completed', 'closed', 'archived'],
  pending: ['draft', 'in_progress', 'pending_external', 'completed', 'closed', 'archived'],
  pending_external: ['draft', 'in_progress', 'pending', 'completed', 'closed', 'archived'],
  completed: ['reopened', 'closed', 'archived'],
  closed: ['reopened', 'archived'],
  reopened: ['draft', 'in_progress', 'pending', 'pending_external', 'completed', 'closed', 'archived'],
  archived: ['active', 'reopened'],
};

type CaseFileWorkflowRecord = {
  status: CaseFileStatus;
  created_by: number;
  case?: { status: CaseStatus } | null;
  workflow?: CaseFileWorkflowHints | null;
};

type CaseFileWorkflowInput = CaseFileStatus | CaseFileWorkflowRecord;

function resolveWorkflowInput(input: CaseFileWorkflowInput): {
  status: CaseFileStatus;
  record: CaseFileWorkflowRecord | null;
} {
  if (typeof input === 'string') {
    return { status: input, record: null };
  }
  return { status: input.status, record: input };
}

/** Advisory targets only; the backend validates and authorizes every change. */
export function caseFileWorkflowTargets(
  input: CaseFileWorkflowInput,
  roleCode: string | null | undefined,
): readonly CaseFileStatus[] {
  const { status, record } = resolveWorkflowInput(input);
  if (record?.case && !canMutateCaseFileUnderCase(record.case.status)) {
    return [];
  }
  if (!canCreateCaseFiles(roleCode)) {
    return [];
  }

  const allowed =
    record?.workflow?.allowed_status_transitions ??
    CASE_FILE_TRANSITIONS_FALLBACK[status] ??
    [];
  const manager = canManageCases(roleCode);

  return allowed.filter(
    (target) =>
      target !== status &&
      (manager || !CASE_FILE_APPROVAL_STATUSES_FALLBACK.includes(target)),
  );
}

export function canManageCaseFileWorkflow(
  input: CaseFileWorkflowInput,
  roleCode: string | null | undefined,
): boolean {
  return caseFileWorkflowTargets(input, roleCode).length > 0;
}

/** Advisory metadata gate; the backend reapplies all role and scope checks. */
export function canEditCaseFileMetadata(
  record: CaseFileWorkflowRecord | null | undefined,
  roleCode: string | null | undefined,
  userId: number | undefined,
): boolean {
  if (!record || !canUpdateCaseFile(record, roleCode, userId)) {
    return false;
  }
  if (!record.case || !canMutateCaseFileUnderCase(record.case.status)) {
    return false;
  }

  return (
    record.workflow?.metadata_editable ??
    CASE_FILE_METADATA_MUTABLE_STATUSES_FALLBACK.includes(record.status)
  );
}

export function canStaffMoveCaseFile(input: CaseFileWorkflowInput): boolean {
  return caseFileWorkflowTargets(input, 'staff').length > 0;
}

export function canOfficerMoveCaseFile(
  input: CaseFileWorkflowInput,
  roleCode: string | null | undefined,
): boolean {
  return canManageCases(roleCode) && caseFileWorkflowTargets(input, roleCode).length > 0;
}

export function caseTypeLabel(
  caseType: SafeCaseTypeSummary | null | undefined,
  _fallbackId?: number | null,
): string {
  if (caseType) {
    return `${caseType.code} — ${caseType.name}`;
  }
  return t('အမှုအမျိုးအစား မရနိုင်ပါ');
}

export function generatedCaseNumberLabel(
  record: Pick<CaseRecord, 'case_number' | 'numbering_year' | 'sequence_no'> | null | undefined,
): string {
  if (!record) {
    return COPY.none;
  }
  return `${record.case_number} · ${record.numbering_year}/${record.sequence_no}`;
}

export function generatedFileNumberLabel(
  fileNumber: string | null | undefined,
  fallbackReference?: string | null,
): string {
  return fileNumber || fallbackReference || COPY.none;
}

export function classificationLabel(
  classification: SecurityClassification | null | undefined,
): string {
  switch (classification) {
    case 'unclassified':
      return t('အမျိုးအစား မသတ်မှတ်ရ');
    case 'public':
      return t('အများဆိုင်');
    case 'internal':
      return t('အတွင်းစာ');
    case 'restricted':
      return t('ကန့်သတ်');
    case 'confidential':
      return t('လျှို့ဝှက်');
    case 'secret':
      return t('အလွန်လျှို့ဝှက်');
    case 'top_secret':
      return t('အလွန်လျှို့ဝှက်ဆုံး');
    default:
      return COPY.none;
  }
}

export function safeUserLabel(
  user: SafeCaseUser | null | undefined,
): string {
  if (!user) {
    return COPY.unknown;
  }
  return user.fullName || user.username || COPY.unknown;
}

export function safeUserSubLabel(
  user: SafeCaseUser | null | undefined,
): string {
  if (!user) {
    return COPY.safeProjectionNote;
  }
  return `@${user.username} · ${formatRoleLabel(user.roleCode)}`;
}

export function caseDepartmentLabel(
  department: SafeCaseDepartment | null | undefined,
  _fallbackId?: number | null,
): string {
  if (department) {
    return `${department.code} — ${department.name}`;
  }
  return t('ဌာန မရနိုင်ပါ');
}

export function caseSectionLabel(
  section: SafeCaseSection | null | undefined,
  _fallbackId?: number | null,
): string {
  if (section) {
    return `${section.code} — ${section.name}`;
  }
  return t('ဌာနခွဲ မရနိုင်ပါ');
}

export function caseSummaryLabel(
  summary: SafeCaseSummary | null | undefined,
): string {
  if (!summary) {
    return t("အမှု မရှိပါ");
  }
  return `${summary.case_number} · ${summary.title}`;
}

export function caseTransitionHint(target: CaseStatus): string {
  const hints: Record<CaseStatus, string> = {
    open: t("အမှုကို ဖွင့်ရန် အကြောင်းပြချက် ထည့်ပါ။"),
    in_progress: t("အမှုကို လုပ်ဆောင်နေသည်ဟု သတ်မှတ်ရန် အကြောင်းပြချက် ထည့်ပါ။"),
    on_hold: t("အမှုကို ရပ်ဆိုင်းရန် အကြောင်းပြချက် ထည့်ပါ။"),
    closed: t("အမှုကို ပိတ်သိမ်းရန် အကြောင်းပြချက် ထည့်ပါ။"),
    reopened: t("ပိတ်သိမ်းထားသော အမှုကို ပြန်လည်ဖွင့်ရန် အကြောင်းပြချက် ထည့်ပါ။"),
    cancelled: t("အမှုကို ပယ်ဖျက်ရန် အကြောင်းပြချက် ထည့်ပါ။"),
  };
  return hints[target];
}
