import type { BadgeVariant } from '../components/ui';
import { localizeMap, t } from './i18n';
import type {
  AssignmentRequest,
  AssignmentRequestAction,
  AssignmentRequestStatus,
  AssignmentRequestType,
  AssistantSecretaryMapping,
  OrganizationUser,
  UserDepartmentAssignment,
  UserSectionAssignment,
} from '../types/organization';

export const REQUEST_TYPE_LABELS: Record<AssignmentRequestType, string> = localizeMap({
  department_assignment: 'ဌာန တာဝန်ခွဲဝေမှု',
  section_assignment: 'ဌာနခွဲ တာဝန်ခွဲဝေမှု',
  assistant_secretary_mapping: 'လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှု',
});

export const REQUEST_ACTION_LABELS: Record<AssignmentRequestAction, string> = localizeMap({
  assign: 'တာဝန်ပေးရန်',
  transfer: 'လွှဲပြောင်းရန်',
  unassign: 'တာဝန်ဖယ်ရှားရန်',
});

export const REQUEST_STATUS_LABELS: Record<AssignmentRequestStatus, string> = localizeMap({
  pending: 'ဆိုင်းငံ့',
  approved: 'အတည်ပြုပြီး',
  rejected: 'ငြင်းပယ်ထားသည်',
  cancelled: 'ပယ်ဖျက်ထားသည်',
});

const REQUEST_TYPE_VARIANTS: Record<AssignmentRequestType, BadgeVariant> = {
  department_assignment: 'brand',
  section_assignment: 'info',
  assistant_secretary_mapping: 'accent',
};

const REQUEST_ACTION_VARIANTS: Record<AssignmentRequestAction, BadgeVariant> = {
  assign: 'success',
  transfer: 'info',
  unassign: 'warning',
};

export const REQUEST_STATUS_VARIANTS: Record<AssignmentRequestStatus, BadgeVariant> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export function requestTypeVariant(type: AssignmentRequestType): BadgeVariant {
  return REQUEST_TYPE_VARIANTS[type] ?? 'neutral';
}

export function requestActionVariant(action: AssignmentRequestAction): BadgeVariant {
  return REQUEST_ACTION_VARIANTS[action] ?? 'neutral';
}

export function requestStatusVariant(status: AssignmentRequestStatus): BadgeVariant {
  return REQUEST_STATUS_VARIANTS[status] ?? 'neutral';
}

const ROLE_LABELS: Record<string, string> = localizeMap({
  system_administrator: 'System Administrator',
  executive_officer: 'Executive Officer',
  assistant_secretary: 'Assistant Secretary',
  officer: 'Officer',
  staff: 'Staff',
});

export function userLabel(user: OrganizationUser | null | undefined): string {
  if (!user) {
    return t("မသိရှိသော အသုံးပြုသူ");
  }
  return user.fullName || user.username || t("အသုံးပြုသူ အချက်အလက် မရနိုင်ပါ");
}

export function userSubLabel(user: OrganizationUser | null | undefined): string {
  if (!user) {
    return t("လုံခြုံသော အသုံးပြုသူ အချက်အလက် မရနိုင်ပါ");
  }
  const role = user.roleCode
    ? ROLE_LABELS[user.roleCode] ?? user.roleCode.replace(/_/g, ' ')
    : t("အခန်းကဏ္ဍ မရှိပါ");
  return `${user.username} · ${role}`;
}

export function departmentLabel(
  department: { code: string; name: string } | null | undefined,
  fallbackId?: number | null,
): string {
  void fallbackId;
  if (department) {
    return `${department.code} — ${department.name}`;
  }
  return t("ဌာန အချက်အလက် မရနိုင်ပါ");
}

export function sectionLabel(
  section: { code: string; name: string } | null | undefined,
  fallbackId?: number | null,
): string {
  void fallbackId;
  if (section) {
    return `${section.code} — ${section.name}`;
  }
  return t("ဌာနခွဲ အချက်အလက် မရနိုင်ပါ");
}

export function requestTargetLabel(request: AssignmentRequest): string {
  if (request.target_section || request.target_section_id) {
    return sectionLabel(request.target_section, request.target_section_id);
  }
  if (request.target_department || request.target_department_id) {
    return departmentLabel(request.target_department, request.target_department_id);
  }
  return t("ပစ်မှတ် မရှိပါ");
}

export interface ReviewerContext {
  roleCode: string | null | undefined;
  userId?: number;
  departmentId?: number | null;
}

/**
 * Mirrors the backend `isExternalOfficerEntry` rule, including requests for
 * Officers who do not yet have an account (provisional identity fields).
 */
export function isCrossDepartmentOfficerEntry(
  request: AssignmentRequest,
): boolean {
  if (
    request.request_type !== 'department_assignment' ||
    request.action === 'unassign' ||
    request.target_department_id === null
  ) {
    return false;
  }

  const roleCode =
    request.user?.roleCode ??
    (request.external_officer_full_name ? 'officer' : null);

  if (roleCode !== 'officer') {
    return false;
  }

  return (
    request.source_department_id === null ||
    Number(request.source_department_id) !==
      Number(request.target_department_id)
  );
}

/**
 * UX mirror of the backend `assertReviewer` rule. The server remains
 * authoritative; this only avoids offering actions that cannot succeed.
 */
export function canReviewRequest(
  request: AssignmentRequest,
  context: ReviewerContext,
): boolean {
  if (request.status !== 'pending') {
    return false;
  }

  if (context.roleCode === 'system_administrator') {
    const hasEvidence =
      'approval_evidence' in request &&
      Boolean(request.approval_evidence);
    return isCrossDepartmentOfficerEntry(request) && hasEvidence;
  }

  if (context.roleCode !== 'assistant_secretary') {
    return false;
  }

  if (context.userId && request.user_id === context.userId) {
    return false;
  }

  if (context.departmentId === null || context.departmentId === undefined) {
    return false;
  }

  const relevantDepartmentIds = [
    request.source_department_id,
    request.target_department_id,
    request.user?.departmentId ?? null,
  ].filter((id): id is number => id !== null && id !== undefined);

  return (
    relevantDepartmentIds.length > 0 &&
    relevantDepartmentIds.every(
      (id) => Number(id) === Number(context.departmentId),
    )
  );
}

export function canCancelRequest(
  request: AssignmentRequest,
  roleCode: string | null | undefined,
  userId: number | undefined,
): boolean {
  return (
    request.status === 'pending' &&
    (roleCode === 'system_administrator' || request.requested_by === userId)
  );
}

export function assignmentSubject(
  assignment:
    | UserDepartmentAssignment
    | UserSectionAssignment
    | AssistantSecretaryMapping,
): OrganizationUser | null {
  return assignment.user;
}

export function assignmentAssigner(
  assignment:
    | UserDepartmentAssignment
    | UserSectionAssignment
    | AssistantSecretaryMapping,
): OrganizationUser | null {
  return assignment.assigner;
}
