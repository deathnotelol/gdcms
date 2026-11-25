import {
  type AlertVariant,
  type BadgeVariant,
} from '../components/ui';
import { COPY, localizeMap, t } from './i18n';
import { formatRoleLabel } from './navigation';
import type {
  CaseFileCategory,
  CaseFileStatus,
  CaseFileWorkflowStatus,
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

export const CASE_FILE_CATEGORY_LABELS: Record<CaseFileCategory, string> = localizeMap({
  document: 'စာရွက်စာတမ်း',
  evidence: 'အထောက်အထား',
  correspondence: 'စာပေးစာယူ',
  other: 'အခြား',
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

const CATEGORY_VARIANTS: Record<CaseFileCategory, BadgeVariant> = {
  document: 'info',
  evidence: 'warning',
  correspondence: 'brand',
  other: 'neutral',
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

export function caseCategoryVariant(category: CaseFileCategory): BadgeVariant {
  return CATEGORY_VARIANTS[category] ?? 'neutral';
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

export function caseCategoryLabel(
  category: CaseFileCategory | null | undefined,
): string {
  return category ? CASE_FILE_CATEGORY_LABELS[category] ?? category : COPY.unknown;
}

export function transitionTargets(
  status: CaseStatus,
): readonly CaseStatus[] {
  return CASE_TRANSITIONS[status] ?? [];
}

export function isTerminalCaseStatus(status: CaseStatus): boolean {
  return transitionTargets(status).length === 0;
}

/** Closed and cancelled cases reject content assignments and file mutations. */
export function isCaseStatusMutable(status: CaseStatus): boolean {
  return status !== 'closed' && status !== 'cancelled';
}

/** Closed cases cannot be edited or reassigned, but can be reopened. */
export function isCaseMutable(record: CaseRecord): boolean {
  return isCaseStatusMutable(record.status);
}

export function canManageCases(roleCode: string | null | undefined): boolean {
  return roleCode === 'assistant_secretary' || roleCode === 'officer';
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
  if (!record) {
    return false;
  }
  return canManageCases(roleCode) || record.created_by === userId;
}

/**
 * Advisory workflow targets only; the server validates every transition.
 * Staff may move active working states. Completed/closed/reopened files require
 * officer or assistant-secretary review. Administrative/executive roles never
 * receive routine mutation controls here.
 */
/** Staff may move only between these working states. */
const STAFF_WORKFLOW_TARGETS: readonly CaseFileWorkflowStatus[] = [
  'draft',
  'in_progress',
  'pending',
  'pending_external',
];

/** Officer/assistant-secretary-only states, plus the legacy `active` alias. */
const OFFICER_WORKFLOW_STATUSES: readonly CaseFileStatus[] = [
  ...STAFF_WORKFLOW_TARGETS,
  'completed',
  'closed',
  'reopened',
  'active',
  'archived',
];

function isWorkflowStatus(status: CaseFileStatus): status is CaseFileWorkflowStatus {
  return STAFF_WORKFLOW_TARGETS.includes(status as CaseFileWorkflowStatus);
}

export function canStaffMoveCaseFile(status: CaseFileStatus): boolean {
  return isWorkflowStatus(status);
}

export function canOfficerMoveCaseFile(
  status: CaseFileStatus,
  roleCode: string | null | undefined,
): boolean {
  return canManageCases(roleCode) && OFFICER_WORKFLOW_STATUSES.includes(status);
}

/**
 * Advisory targets only. The backend remains authoritative for every
 * transition. Administrative and executive roles never receive routine
 * case-file mutations here.
 */
export function caseFileWorkflowTargets(
  status: CaseFileStatus,
  roleCode: string | null | undefined,
): readonly CaseFileStatus[] {
  if (canManageCases(roleCode)) {
    return OFFICER_WORKFLOW_STATUSES.filter((target) => target !== status);
  }
  if (roleCode === 'staff' && isWorkflowStatus(status)) {
    return STAFF_WORKFLOW_TARGETS.filter((target) => target !== status);
  }
  return [];
}

export function canManageCaseFileWorkflow(
  status: CaseFileStatus,
  roleCode: string | null | undefined,
): boolean {
  return caseFileWorkflowTargets(status, roleCode).length > 0;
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

export interface CaseRoleContext {
  title: string;
  note: string;
  variant: AlertVariant;
  chips: readonly string[];
}

/**
 * Advisory UX only. The backend remains authoritative for scope, assignment,
 * classification, and every lifecycle transition.
 */
export function caseRoleContext(
  roleCode: string | null | undefined,
): CaseRoleContext {
  switch (roleCode) {
    case 'system_administrator':
      return {
        title: t("System Administrator — ပုံမှန်လုပ်ငန်းစဉ်အပြင်"),
        note: t("အမှုအချက်အလက်အားလုံးကို ဖတ်ရှုနိုင်သော်လည်း အမှုဖန်တီးခြင်း၊ တာဝန်ခွဲဝေခြင်းနှင့် အခြေအနေပြောင်းလဲခြင်းတို့သည် ပုံမှန်လုပ်ငန်းစဉ်အပြင်တွင် ရှိပါသည်။ လိုအပ်ပါက သတ်မှတ်ထားသော ဌာနအတွင်းမှ လက်ထောက်အတွင်းရေးမှူး သို့မဟုတ် အရာရှိထံ ဆက်သွယ်ပါ။"),
        variant: 'warning',
        chips: [
          COPY.outsideRoutineOperations,
          COPY.restrictedByScope,
          COPY.readOnlyView,
        ],
      };
    case 'executive_officer':
      return {
        title: t("Executive Officer — ကြီးကြပ်ရေး မြင်ကွင်း"),
        note: t("ကြီးကြပ်မှုနှင့် ဆုံးဖြတ်ချက်အတွက် အမှုအချက်အလက်များကို ရှုမြင်နိုင်ပါသည်။ အမှုလုပ်ငန်းစဉ် ပြောင်းလဲမှုများကို ဆာဗာမှ ခွင့်ပြုထားသော အခန်းကဏ္ဍနှင့် ဌာနနယ်နိမိတ်အတွင်းသာ ဆောင်ရွက်ပါသည်။"),
        variant: 'warning',
        chips: [COPY.outsideRoutineOperations, COPY.restrictedByScope],
      };
    case 'assistant_secretary':
      return {
        title: t("Assistant Secretary — သတ်မှတ်ဌာန ကြီးကြပ်ရေး"),
        note: t("သတ်မှတ်ထားသော ဌာနအတွင်း အမှုများကို စီမံနိုင်ပါသည်။ ဌာနခွဲနှင့် တာဝန်ခွဲဝေမှု စည်းမျဉ်းများကို ဆာဗာမှ ဆက်လက်စစ်ဆေးပါသည်။"),
        variant: 'info',
        chips: [COPY.restrictedByScope, t("ဌာနအလိုက် ကြီးကြပ်ရေး")],
      };
    case 'officer':
      return {
        title: t("Officer — ဌာနခွဲ လုပ်ငန်းအခန်းကဏ္ဍ"),
        note: t("မိမိတာဝန်ခံထားသော ဌာနခွဲနှင့် မိမိအား တာဝန်ပေးထားသော အမှုများအတွင်းသာ အမှုလုပ်ငန်းစဉ်ကို ဆောင်ရွက်နိုင်ပါသည်။"),
        variant: 'info',
        chips: [COPY.restrictedByScope, t("ဌာနခွဲနှင့် တာဝန်ခံအမှု")],
      };
    case 'staff':
      return {
        title: t("Staff — တာဝန်ပေးထားသော အမှုများ"),
        note: t("မိမိအား တာဝန်ပေးထားသော အမှုများကိုသာ မြင်ရပါသည်။ အမှုဖိုင်များ ထပ်ထည့်ခြင်းနှင့် မိမိဖန်တီးထားသော ဖိုင်များ ပြင်ဆင်ခြင်းတို့ လုပ်ဆောင်နိုင်ပါသည်။"),
        variant: 'info',
        chips: [COPY.restrictedByScope, t("အမှုဖိုင် ပြင်ဆင်ခွင့်")],
      };
    default:
      return {
        title: COPY.unknown,
        note: COPY.scopeProtected,
        variant: 'info',
        chips: [COPY.readOnlyView],
      };
  }
}
