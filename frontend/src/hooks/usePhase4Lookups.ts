import { useAuth } from '../context/AuthContext';
import { formatRoleLabel } from '../lib/navigation';
import type { DirectoryUser } from '../types/organization';

import { useDocumentOptions } from './useDocumentOptions';
import { useOrganizationDirectory } from './useOrganizationDirectory';

/**
 * Human-readable lookup data for Phase 4 filters and forms.
 *
 * Numeric IDs remain only in option values sent to the API. Department and
 * Section data are loaded from the same scope-enforced organization endpoints
 * used by the Organization workspace, so this hook never widens access.
 */
export function phase4UserLabel(user: DirectoryUser): string {
  const name = user.fullName || user.username;
  const role = formatRoleLabel(user.roleCode);
  return role ? `${name} (@${user.username} · ${role})` : `${name} (@${user.username})`;
}

export function usePhase4Lookups(enabled = true) {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const directory = useOrganizationDirectory({
    enabled,
    isAdmin: roleCode === 'system_administrator',
    isAssistantSecretary: roleCode === 'assistant_secretary',
    scopeDepartmentId: session?.user.departmentId ?? null,
  });
  const documents = useDocumentOptions(enabled);

  return {
    departments: directory.departments,
    sections: directory.sections,
    users: directory.users,
    cases: documents.cases,
    caseFiles: documents.caseFiles,
    letters: documents.letters,
    loading: directory.loading || documents.loading,
    error: directory.error ?? documents.error,
  };
}
