import { useCallback, useState } from 'react';

import {
  Badge,
  PageHeader,
  type BadgeVariant,
} from '../../components/ui';
import {
  CaseFileListPanel,
} from '../../components/cases/CaseFileListPanel';
import { ScopeNote } from '../../components/organization/OrganizationBits';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';
import { CreateCaseFileDialog } from '../../components/cases/CaseForms';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../lib/i18n';
import { canCreateCaseFiles } from '../../lib/case-management';
import { formatRoleLabel } from '../../lib/navigation';

function roleBadgeVariant(roleCode: string | null | undefined): BadgeVariant {
  if (roleCode === 'system_administrator') {
    return 'warning';
  }
  if (roleCode === 'executive_officer') {
    return 'accent';
  }
  return canCreateCaseFiles(roleCode) ? 'brand' : 'info';
}

export function CaseFilesPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const userId = session?.user.id;
  const [reloadSignal, setReloadSignal] = useState(0);
  const [createFileOpen, setCreateFileOpen] = useState(false);

  const fileCreator = canCreateCaseFiles(roleCode);

  const refreshList = useCallback(() => {
    setReloadSignal((value) => value + 1);
  }, []);

  return (
    <div className="org-workspace org-workspace-exec case-workspace">
      <PageHeader
        eyebrow={t('အမှုဖိုင် လုပ်ငန်းခွင်')}
        title={t('အမှုဖိုင် စီမံခန့်ခွဲမှု')}
        description={t('အမှုဖိုင်များကို သီးခြား မှတ်ပုံတင်၊ ပြင်ဆင်၊ အခြေအနေ ပြောင်းလဲပြီး မိဘအမှုနှင့် ချိတ်ဆက်မှုကို ကြည့်ရှုပါ။')}
        variant="workspace"
        actions={
          <>
            <Badge variant={roleBadgeVariant(roleCode)}>
              {formatRoleLabel(roleCode)}
            </Badge>
            {fileCreator ? (
              <button
                type="button"
                className="button button-primary"
                onClick={() => setCreateFileOpen(true)}
              >
                {t('အမှုဖိုင် ထည့်သွင်းရန်')}
              </button>
            ) : null}
          </>
        }
      />

      <WorkflowTrail
        active={1}
        note={
          fileCreator
            ? t('မိဘအမှုကို ရွေးပြီးမှ အမှုဖိုင်အသစ် မှတ်ပုံတင်နိုင်ပါသည်။')
            : t('မိမိခွင့်ပြုထားသော အမှုဖိုင်များသာ ပြသပါသည်။')
        }
      />

      <ScopeNote variant="workspace">
        {t('ဝင်ရောက်ခွင့်နှင့် လုပ်ငန်းစဉ် စည်းမျဉ်းများကို ဆာဗာမှ အတည်ပြုပါသည်။')}
      </ScopeNote>

      <CaseFileListPanel
        roleCode={roleCode}
        userId={userId}
        reloadSignal={reloadSignal}
      />

      <CreateCaseFileDialog
        open={createFileOpen}
        onClose={() => setCreateFileOpen(false)}
        onCreated={refreshList}
      />
    </div>
  );
}
