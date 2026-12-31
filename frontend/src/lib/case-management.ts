import type { BadgeVariant } from '../components/ui';
import { COPY, getLocale, localizeMap, t } from './i18n';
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

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = localizeMap({
  open: 'ဖွင့်ထားသည်',
  in_progress: 'ဆောင်ရွက်နေသည်',
  on_hold: 'ယာယီရပ်နားထားသည်',
  closed: 'ပိတ်သိမ်းပြီး',
  reopened: 'ပြန်လည်ဖွင့်ထားသည်',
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
  in_progress: 'ဆောင်ရွက်နေသည်',
  pending: 'စောင့်ဆိုင်းနေသည်',
  pending_external: 'ပြင်ပအကြောင်းပြန်ချက် စောင့်ဆိုင်းနေသည်',
  completed: 'ပြီးစီးပြီး',
  closed: 'ပိတ်သိမ်းပြီး',
  reopened: 'ပြန်လည်ဖွင့်ထားသည်',
  archived: 'မော်ကွန်းတင်ပြီး',
  active: 'ဆောင်ရွက်ဆဲ',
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
  includeCancellation = false,
): readonly CaseStatus[] {
  return (CASE_TRANSITIONS[status] ?? []).filter((target) => includeCancellation || target !== 'cancelled');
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

/** Staff may edit Cases assigned to them; the API enforces assignment scope. */
export function canEditCases(roleCode: string | null | undefined): boolean {
  return canManageCases(roleCode) || roleCode === 'staff';
}

/** Staff may register a Case, but do not receive Officer/AS management actions. */
export function canCreateCases(roleCode: string | null | undefined): boolean {
  return canManageCases(roleCode) || roleCode === 'staff';
}

/** Explains the server-enforced Case read scope for each GDCMS role. */
export function caseListScopeDescription(
  roleCode: string | null | undefined,
): string {
  switch (roleCode) {
    case 'system_administrator':
      return t('ခွင့်ပြုထားသော ဌာနများရှိ အမှုမှတ်တမ်းများကို ကြည့်ရှုနိုင်ပါသည်။');
    case 'executive_officer':
      return t('ကြည့်ရှုခွင့်ရှိသော အမှုမှတ်တမ်းများကို ကြည့်ရှုနိုင်ပါသည်။');
    case 'assistant_secretary':
      return t('မိမိတာဝန်ယူထားသော ဌာနအတွင်းရှိ အမှုမှတ်တမ်းများကို ကြည့်ရှုနိုင်ပါသည်။');
    case 'officer':
      return t('မိမိဌာန၏ တာဝန်ကျ Section အတွင်းရှိ သို့မဟုတ် မိမိထံ တာဝန်ပေးအပ်ထားသော အမှုများကိုသာ ကြည့်ရှုနိုင်ပါသည်။');
    case 'staff':
      return t('မိမိဌာနအတွင်းရှိ အမှုအချက်အလက်များကို ကြည့်ရှုနိုင်ပြီး မိမိထံ တာဝန်ပေးအပ်ထားသော အမှုများကို ဆောင်ရွက်နိုင်ပါသည်။');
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

function containsMyanmarText(value: string): boolean {
  return /[\u1000-\u109F]/.test(value);
}

export function caseTypeLabel(
  caseType: SafeCaseTypeSummary | null | undefined,
  _fallbackId?: number | null,
): string {
  if (caseType) {
    // Case Type records currently store one name only. Avoid showing a
    // Burmese-only name in the English UI; the stable code remains useful.
    const name =
      getLocale() === 'en' && containsMyanmarText(caseType.name)
        ? ''
        : caseType.name;
    return name ? caseType.code + ' — ' + name : caseType.code;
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
    const name =
      getLocale() === 'en' && containsMyanmarText(department.name)
        ? ''
        : department.name;
    return name ? department.code + ' — ' + name : department.code;
  }
  return t('ဌာန မရနိုင်ပါ');
}

export function caseSectionLabel(
  section: Pick<SafeCaseSection, 'code' | 'name'> | null | undefined,
  _fallbackId?: number | null,
): string {
  if (section) {
    const name =
      getLocale() === 'en' && containsMyanmarText(section.name)
        ? ''
        : section.name;
    return name ? section.code + ' — ' + name : section.code;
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
