import { useCallback, useEffect, useState } from 'react';

import { getErrorMessage } from '../lib/api';
import {
  assistantSecretaryMappingsApi,
  departmentsApi,
  sectionsApi,
  userDepartmentAssignmentsApi,
  userSectionAssignmentsApi,
} from '../services/organizationApi';
import { usersApi } from '../services/usersApi';
import type {
  Department,
  DirectoryUser,
  OrganizationUser,
  SafeDepartment,
  Section,
  SectionDepartment,
} from '../types/organization';
import type { ManagedUser } from '../types/users';

export interface OrganizationDirectory {
  departments: Department[];
  sections: Section[];
  users: DirectoryUser[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export interface OrganizationDirectoryOptions {
  enabled: boolean;
  isAdmin: boolean;
  isAssistantSecretary: boolean;
  scopeDepartmentId: number | null;
}

function directoryUser(
  user: OrganizationUser,
  sectionId?: number | null,
): DirectoryUser {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    roleId: 0,
    isActive: true,
    roleCode: user.roleCode,
    sectionId,
    departmentId: user.departmentId,
  };
}

function toDepartment(
  source: SafeDepartment | SectionDepartment | null | undefined,
): Department | null {
  if (!source) {
    return null;
  }

  return {
    id: source.id,
    name: source.name,
    code: source.code,
    unitType: 'unitType' in source ? source.unitType : 'department',
    isActive: 'isActive' in source ? source.isActive : true,
    createdAt: '',
    updatedAt: '',
    users: [],
  };
}

/**
 * Loads the human-readable directory for the Organization workspace.
 *
 * System Administrators use the full department/user directory. Scoped roles
 * never call the admin-only Departments endpoint: their Department, Sections,
 * and safe user projections come from scope-enforced organization APIs.
 */
export function useOrganizationDirectory({
  enabled,
  isAdmin,
  isAssistantSecretary,
  scopeDepartmentId,
}: OrganizationDirectoryOptions): OrganizationDirectory {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    if (!enabled) {
      setDepartments([]);
      setSections([]);
      setUsers([]);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError(null);

    const departmentsRequest = isAdmin
      ? departmentsApi.list(controller.signal)
      : Promise.resolve<Department[]>([]);

    // GET /api/users is the only admin projection that includes role and
    // Department identifiers. Department rows intentionally omit both.
    const usersRequest = isAdmin
      ? usersApi.list(controller.signal)
      : Promise.resolve<ManagedUser[]>([]);

    const mappingRequest =
      isAssistantSecretary && scopeDepartmentId
        ? assistantSecretaryMappingsApi.mine(
            { page: 1, limit: 20 },
            controller.signal,
          )
        : Promise.resolve(null);

    Promise.all([
      departmentsRequest,
      sectionsApi.list(undefined, controller.signal),
      mappingRequest,
      usersRequest,
    ])
      .then(async ([departmentRows, sectionRows, mappingRows, managedUsers]) => {
        if (!active) {
          return;
        }

        const departmentById = new Map<number, Department>();
        for (const department of departmentRows) {
          departmentById.set(department.id, department);
        }
        for (const section of sectionRows) {
          const department = toDepartment(section.department);
          if (department && !departmentById.has(department.id)) {
            departmentById.set(department.id, department);
          }
        }
        for (const mapping of mappingRows?.data ?? []) {
          const department = toDepartment(mapping.department);
          if (department && !departmentById.has(department.id)) {
            departmentById.set(department.id, department);
          }
        }

        const userRequests: Array<
          Promise<{
            data: Array<{
              user: OrganizationUser | null;
              section_id?: number;
              department?: SafeDepartment | null;
            }>;
          }>
        > = [];

        if (!isAdmin && scopeDepartmentId) {
          userRequests.push(
            userSectionAssignmentsApi.list(
              { page: 1, limit: 100, department_id: scopeDepartmentId },
              controller.signal,
            ) as Promise<{
              data: Array<{
                user: OrganizationUser | null;
                section_id?: number;
                department?: SafeDepartment | null;
              }>;
            }>,
            userDepartmentAssignmentsApi.list(
              { page: 1, limit: 100, department_id: scopeDepartmentId },
              controller.signal,
            ) as Promise<{
              data: Array<{
                user: OrganizationUser | null;
                section_id?: number;
                department?: SafeDepartment | null;
              }>;
            }>,
          );

          if (isAssistantSecretary) {
            userRequests.push(
              assistantSecretaryMappingsApi.list(
                { page: 1, limit: 100, department_id: scopeDepartmentId },
                controller.signal,
              ) as Promise<{
                data: Array<{
                  user: OrganizationUser | null;
                  section_id?: number;
                  department?: SafeDepartment | null;
                }>;
              }>,
            );
          }
        }

        const userResults = await Promise.allSettled(userRequests);
        if (!active) {
          return;
        }

        const userById = new Map<number, DirectoryUser>();
        if (isAdmin) {
          for (const user of managedUsers) {
            userById.set(user.id, {
              id: user.id,
              username: user.username,
              fullName: user.fullName,
              roleId: user.roleId ?? 0,
              isActive: user.isActive,
              roleCode: user.role?.code ?? null,
              sectionId: null,
              departmentId: user.departmentId,
            });
          }
        } else {
          for (const result of userResults) {
            if (result.status !== 'fulfilled') {
              continue;
            }
            for (const row of result.value.data) {
              const department = toDepartment(row.department);
              if (department && !departmentById.has(department.id)) {
                departmentById.set(department.id, department);
              }
              if (!row.user) {
                continue;
              }
              userById.set(
                row.user.id,
                directoryUser(row.user, row.section_id),
              );
            }
          }
        }

        setDepartments(Array.from(departmentById.values()));
        setSections(sectionRows);
        setUsers(Array.from(userById.values()));
      })
      .catch((caught: unknown) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setError(getErrorMessage(caught));
        setDepartments([]);
        setSections([]);
        setUsers([]);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    enabled,
    isAdmin,
    isAssistantSecretary,
    scopeDepartmentId,
    reloadToken,
  ]);

  return { departments, sections, users, loading, error, reload };
}
