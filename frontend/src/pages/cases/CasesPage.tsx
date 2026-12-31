import { useState } from 'react';

import {
  Badge,
  PageHeader,
  type BadgeVariant,
} from '../../components/ui';
import { CaseListPanel } from '../../components/cases/CaseListPanel';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';
import { CreateCaseDialog } from '../../components/cases/CaseForms';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../lib/i18n';
import {
  canCreateCases,
  canManageCases,
  caseListScopeDescription,
} from '../../lib/case-management';
import { formatRoleLabel } from '../../lib/navigation';

function roleBadgeVariant(roleCode: string | null | undefined): BadgeVariant {
  if (roleCode === 'system_administrator') return 'warning';
  if (roleCode === 'executive_officer') return 'accent';
  return canManageCases(roleCode) ? 'brand' : 'info';
}

export function CasesPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const [reloadSignal, setReloadSignal] = useState(0);
  const [createCaseOpen, setCreateCaseOpen] = useState(false);
  const canCreate = canCreateCases(roleCode);

  function refreshList() {
    setReloadSignal((value) => value + 1);
  }

  return (
    <div className="org-workspace org-workspace-exec case-workspace">
      <PageHeader
        eyebrow={t('အမှုမှတ်တမ်း')}
        title={t('အမှုများ')}
        description={t('အမှုတစ်ခုချင်းစီ၏ အကြောင်းအရာ၊ တာဝန်ခံနှင့် လက်ရှိအခြေအနေကို ဒီနေရာတွင် ကြည့်ရှုစီမံနိုင်ပါသည်။')}
        variant="workspace"
        actions={
          <>
            <Badge variant={roleBadgeVariant(roleCode)}>
              {formatRoleLabel(roleCode)}
            </Badge>
            {canCreate ? (
              <button type="button" className="button button-primary" onClick={() => setCreateCaseOpen(true)}>
                {t('အမှုအသစ် မှတ်ပုံတင်ရန်')}
              </button>
            ) : null}
          </>
        }
      />

      <WorkflowTrail active={0} note={caseListScopeDescription(roleCode)} />

      <CaseListPanel
        roleCode={roleCode}
        userId={session?.user.id ?? null}
        reloadSignal={reloadSignal}
      />

      <CreateCaseDialog
        open={createCaseOpen}
        onClose={() => setCreateCaseOpen(false)}
        onCreated={refreshList}
      />
    </div>
  );
}
