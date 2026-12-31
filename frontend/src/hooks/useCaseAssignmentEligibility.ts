import { useEffect, useState } from 'react';

import { getErrorMessage } from '../lib/api';
import { t } from '../lib/i18n';
import {
  assistantSecretaryMappingsApi,
  userDepartmentAssignmentsApi,
  userSectionAssignmentsApi,
} from '../services/organizationApi';
import type { PaginatedResponse } from '../types/api';
import type {
  AssistantSecretaryMapping,
  DirectoryUser,
  UserDepartmentAssignment,
  UserSectionAssignment,
} from '../types/organization';

const PAGE_LIMIT = 100;
const OFFICER = 'officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const STAFF = 'staff';

export interface AuthorizedCaseSection {
  id: number;
  name: string;
  code: string;
  isActive: boolean;
  departmentId: number | null;
  departmentLabel: string | null;
}

export interface CaseCreationAuthority {
  section: AuthorizedCaseSection | null;
  sectionId: number | null;
  departmentId: number | null;
  loading: boolean;
  error: string | null;
}

interface EligibleAssigneesState {
  users: DirectoryUser[];
  loading: boolean;
  error: string | null;
}

const EMPTY_AUTHORITY: CaseCreationAuthority = {
  section: null,
  sectionId: null,
  departmentId: null,
  loading: false,
  error: null,
};

const EMPTY_ASSIGNEES: EligibleAssigneesState = {
  users: [],
  loading: false,
  error: null,
};

async function collectPages<T>(
  loadPage: (
    page: number,
    signal: AbortSignal,
  ) => Promise<PaginatedResponse<T>>,
  signal: AbortSignal,
): Promise<T[]> {
  const first = await loadPage(1, signal);
  if (signal.aborted) {
    return [];
  }

  const rows = [...first.data];
  const totalPages = Math.max(1, first.pagination.totalPages || 1);

  for (let page = 2; page <= totalPages; page += 1) {
    const next = await loadPage(page, signal);
    if (signal.aborted) {
      return [];
    }
    rows.push(...next.data);
  }

  return rows;
}

/**
 * Resolves the authoritative Department/Section an actor may use for Case
 * assignment. Officers receive their current active Section from assignment
 * history; Assistant Secretaries receive their active mapped Department.
 */
export function useCaseCreationAuthority(
  enabled: boolean,
  roleCode: string | null | undefined,
): CaseCreationAuthority {
  const [state, setState] = useState<CaseCreationAuthority>(EMPTY_AUTHORITY);

  useEffect(() => {
    if (!enabled || (roleCode !== OFFICER && roleCode !== STAFF && roleCode !== ASSISTANT_SECRETARY)) {
      setState({ ...EMPTY_AUTHORITY });
      return;
    }

    const controller = new AbortController();
    setState({ ...EMPTY_AUTHORITY, loading: true });

    if (roleCode === OFFICER || roleCode === STAFF) {
      collectPages<UserSectionAssignment>(
        (page, signal) =>
          userSectionAssignmentsApi.mine(
            { page, limit: PAGE_LIMIT },
            signal,
          ),
        controller.signal,
      )
        .then((rows) => {
          if (controller.signal.aborted) {
            return;
          }

          const activeRows = rows.filter(
            (row) => row.is_active && row.section?.is_active === true,
          );

          if (activeRows.length !== 1) {
            setState({
              ...EMPTY_AUTHORITY,
              error: t('ခွင့်ပြုထားသော ဌာနခွဲ အချက်အလက် မရနိုင်ပါ'),
            });
            return;
          }

          const row = activeRows[0];
          const department = row.section?.department ?? null;
          if (!department?.id) {
            setState({
              ...EMPTY_AUTHORITY,
              error: t('ခွင့်ပြုထားသော ဌာန အချက်အလက် မရနိုင်ပါ'),
            });
            return;
          }

          setState({
            section: {
              id: row.section_id,
              name: row.section?.name ?? '',
              code: row.section?.code ?? '',
              isActive: true,
              departmentId: Number(department.id),
              departmentLabel: `${department.name} (${department.code})`,
            },
            sectionId: row.section_id,
            departmentId: Number(department.id),
            loading: false,
            error: null,
          });
        })
        .catch((caught: unknown) => {
          if (!controller.signal.aborted) {
            setState({ ...EMPTY_AUTHORITY, error: getErrorMessage(caught) });
          }
        });
    } else {
      collectPages<AssistantSecretaryMapping>(
        (page, signal) =>
          assistantSecretaryMappingsApi.mine(
            { page, limit: PAGE_LIMIT },
            signal,
          ),
        controller.signal,
      )
        .then((rows) => {
          if (controller.signal.aborted) {
            return;
          }

          const activeRows = rows.filter((row) => row.is_active);
          if (activeRows.length !== 1 || !activeRows[0].department_id) {
            setState({
              ...EMPTY_AUTHORITY,
              error: t('ခွင့်ပြုထားသော ဌာန အချက်အလက် မရနိုင်ပါ'),
            });
            return;
          }

          setState({
            ...EMPTY_AUTHORITY,
            departmentId: Number(activeRows[0].department_id),
            loading: false,
          });
        })
        .catch((caught: unknown) => {
          if (!controller.signal.aborted) {
            setState({ ...EMPTY_AUTHORITY, error: getErrorMessage(caught) });
          }
        });
    }

    return () => controller.abort();
  }, [enabled, roleCode]);

  return state;
}

/**
 * Builds the Section-dependent Assignee list from current assignment ledgers.
 * History rows are included only when their `is_active` flag is true, and the
 * nested safe user must also expose `is_active: true` and role `staff`.
 */
export function useEligibleCaseAssignees(
  enabled: boolean,
  sectionId: number | null | undefined,
  departmentId: number | null | undefined,
): EligibleAssigneesState {
  const [state, setState] = useState<EligibleAssigneesState>(EMPTY_ASSIGNEES);

  useEffect(() => {
    if (!enabled || !sectionId || !departmentId) {
      setState({ ...EMPTY_ASSIGNEES, users: [] });
      return;
    }

    const controller = new AbortController();
    setState({ ...EMPTY_ASSIGNEES, loading: true });

    const sectionAssignments = collectPages<UserSectionAssignment>(
      (page, signal) =>
        userSectionAssignmentsApi.list(
          {
            page,
            limit: PAGE_LIMIT,
            section_id: sectionId,
            department_id: departmentId,
          },
          signal,
        ),
      controller.signal,
    );

    const departmentAssignments = collectPages<UserDepartmentAssignment>(
      (page, signal) =>
        userDepartmentAssignmentsApi.list(
          { page, limit: PAGE_LIMIT, department_id: departmentId },
          signal,
        ),
      controller.signal,
    );

    Promise.all([sectionAssignments, departmentAssignments])
      .then(([sectionRows, departmentRows]) => {
        if (controller.signal.aborted) {
          return;
        }

        const activeDepartmentUserIds = new Set<number>();
        for (const row of departmentRows) {
          if (
            row.is_active &&
            row.department?.isActive === true &&
            Number(row.department_id) === Number(departmentId)
          ) {
            activeDepartmentUserIds.add(Number(row.user_id));
          }
        }

        const users: DirectoryUser[] = [];
        const seen = new Set<number>();

        for (const row of sectionRows) {
          const user = row.user;
          if (
            !user ||
            !row.is_active ||
            row.section?.is_active !== true ||
            Number(row.section_id) !== Number(sectionId) ||
            user.roleCode !== STAFF ||
            user.is_active !== true ||
            !activeDepartmentUserIds.has(Number(user.id)) ||
            seen.has(Number(user.id))
          ) {
            continue;
          }

          seen.add(Number(user.id));
          users.push({
            id: user.id,
            username: user.username,
            fullName: user.fullName,
            roleId: 0,
            isActive: true,
            roleCode: user.roleCode,
            sectionId: row.section_id,
            departmentId: user.departmentId ?? Number(departmentId),
          });
        }

        users.sort((left, right) => {
          const leftLabel = `${left.fullName || left.username} @${left.username}`;
          const rightLabel = `${right.fullName || right.username} @${right.username}`;
          return leftLabel.localeCompare(rightLabel);
        });

        setState({ users, loading: false, error: null });
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            users: [],
            loading: false,
            error: getErrorMessage(caught),
          });
        }
      });

    return () => controller.abort();
  }, [enabled, sectionId, departmentId]);

  return state;
}
