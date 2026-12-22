import { useCallback, useState } from 'react';

import {
  Badge,
  PageHeader,
  type BadgeVariant,
} from '../../components/ui';
import { CaseFileListPanel } from '../../components/cases/CaseFileListPanel';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';
import { CreateCaseFileDialog } from '../../components/cases/CaseForms';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../lib/i18n';
import { canCreateCaseFiles } from '../../lib/case-management';
import { formatRoleLabel } from '../../lib/navigation';

function roleBadgeVariant(roleCode: string | null | undefined): BadgeVariant {
  if (roleCode === 'system_administrator') return 'warning';
  if (roleCode === 'executive_officer') return 'accent';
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
        eyebrow={t('အမှုလုပ်ငန်းစဉ်')}
        title={t('အမှုဖိုင်များ')}
        description={t('အမှုတစ်ခုချင်းစီနှင့် ချိတ်ဆက်ထားသော အမှုဖိုင်များကို ဒီနေရာတွင် ကြည့်ရှုစီမံနိုင်ပါသည်။')}
        variant="workspace"
        actions={
          <>
            <Badge variant={roleBadgeVariant(roleCode)}>
              {formatRoleLabel(roleCode)}
            </Badge>
            {fileCreator ? (
              <button type="button" className="button button-primary" onClick={() => setCreateFileOpen(true)}>
                {t('အမှုဖိုင်အသစ် ဖန်တီးရန်')}
              </button>
            ) : null}
          </>
        }
      />

      <WorkflowTrail
        active={1}
        note={
          fileCreator
            ? t('အမှုတစ်ခုကို အရင်ရွေးပြီးမှ ၎င်းအောက်တွင် အမှုဖိုင်အသစ် ဖန်တီးနိုင်ပါသည်။')
            : t('သင့်အကောင့်က ကြည့်ရှုခွင့်ရှိသော အမှုဖိုင်များကိုသာ ပြသထားပါသည်။')
        }
      />

      <CaseFileListPanel roleCode={roleCode} userId={userId} reloadSignal={reloadSignal} />

      <CreateCaseFileDialog
        open={createFileOpen}
        onClose={() => setCreateFileOpen(false)}
        onCreated={refreshList}
      />
    </div>
  );
}
