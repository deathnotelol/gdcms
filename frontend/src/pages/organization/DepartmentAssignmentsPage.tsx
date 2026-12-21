import { t } from '../../lib/i18n';
import { Link } from 'react-router-dom';

import { PageHeader } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useOrganizationDirectory } from '../../hooks/useOrganizationDirectory';
import {
  getNavItem,
  getOrganizationWorkspace,
} from '../../lib/navigation';
import { DepartmentAssignmentsPanel } from './DepartmentAssignmentsPanel';

export function DepartmentAssignmentsPage() {
  const { hasRole, session } = useAuth();
  const isAdmin = hasRole('system_administrator');
  const isAssistantSecretary = hasRole('assistant_secretary');
  const canManageSections = isAdmin || isAssistantSecretary;
  const directory = useOrganizationDirectory({
    enabled:
      canManageSections ||
      hasRole('officer') ||
      hasRole('staff') ||
      hasRole('executive_officer'),
    isAdmin,
    isAssistantSecretary,
    scopeDepartmentId: session?.user.departmentId ?? null,
  });
  const workspace = getOrganizationWorkspace('department-assignments');

  return (
    <div className="org-workspace">
      <PageHeader
        eyebrow={t("ဖွဲ့စည်းပုံ အဆင့် 2")}
        title={workspace.label}
        description={workspace.description}
        actions={
          <Link to="/organization" className="org-back-link">
            ← {getNavItem('organization').label}
          </Link>
        }
        variant="workspace"
      />

      <DepartmentAssignmentsPanel directory={directory} />
    </div>
  );
}
