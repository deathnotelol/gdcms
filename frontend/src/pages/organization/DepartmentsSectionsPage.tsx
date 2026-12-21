import { t } from '../../lib/i18n';
import { Link } from 'react-router-dom';

import { Alert, PageHeader } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useOrganizationDirectory } from '../../hooks/useOrganizationDirectory';
import {
  getNavItem,
  getOrganizationWorkspace,
} from '../../lib/navigation';
import { StructurePanel } from './StructurePanel';

export function DepartmentsSectionsPage() {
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
  const workspace = getOrganizationWorkspace('departments-sections');

  return (
    <div className="org-workspace">
      <PageHeader
        eyebrow={t("ဖွဲ့စည်းပုံ အဆင့် 2")}
        title={workspace.label}
        description={
          isAssistantSecretary
            ? t("ဌာန အချက်အလက်၊ ဌာနခွဲ သက်တမ်းစဉ်နှင့် ဝန်ထမ်း ပြင်ဆင်မှုကို သင့်ဌာနအတွင်းတွင် စီမံဆောင်ရွက်ပါ။")
            : workspace.description
        }
        actions={
          <Link to="/organization" className="org-back-link">
            ← {getNavItem('organization').label}
          </Link>
        }
        variant="workspace"
      />

      {isAssistantSecretary ? (
        <div className="workspace-context">
          <Alert
            variant="info"
            density="compact"
            title={t("လက်ထောက်အတွင်းရေးမှူး နယ်နိမိတ်")}
          >
            {t("သင့်ဌာနအတွင်းရှိ ဌာနခွဲများကိုသာ ဖန်တီး၊ ပြင်ဆင်နှင့် အသက်ဝင်/အသက်မဝင် ပြုလုပ်နိုင်ပါသည်။ ဌာနပြောင်းလဲမှုကို ဆာဗာမှ ပိတ်ဆို့ထားပါသည်။")}
          </Alert>
        </div>
      ) : null}

      <StructurePanel
        directory={directory}
        isAssistantSecretary={isAssistantSecretary}
        departmentId={session?.user.departmentId ?? null}
        canManageSections={canManageSections}
        canManageDepartments={isAdmin}
      />
    </div>
  );
}
