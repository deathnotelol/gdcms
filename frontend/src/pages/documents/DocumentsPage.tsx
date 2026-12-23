import { useState } from 'react';

import { PageHeader } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { COPY, t } from '../../lib/i18n';
import { canPerformRoutineStep6 } from '../../lib/step6';
import { DocumentListPanel } from '../../components/documents/DocumentListPanel';
import { CreateDocumentDialog } from '../../components/documents/DocumentForms';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';

export function DocumentsPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const [reloadSignal, setReloadSignal] = useState(0);
  const [createDocumentOpen, setCreateDocumentOpen] = useState(false);
  const canMutate = canPerformRoutineStep6(roleCode);

  function refreshList() {
    setReloadSignal((value) => value + 1);
  }

  return (
    <>
      <PageHeader
        eyebrow={t('စာရွက်စာတမ်း မော်ကွန်း')}
        title={t('စာရွက်စာတမ်းများ')}
        description={t('အမှုဖိုင်နှင့် ချိတ်ဆက်ထားသော စာရွက်စာတမ်းများကို ရှာဖွေ၊ ကြည့်ရှုကာ Version မှတ်တမ်းနှင့် ဖိုင်ရယူမှုများကို စီမံနိုင်ပါသည်။')}
        actions={
          canMutate ? (
            <button
              type="button"
              className="button button-primary"
              onClick={() => setCreateDocumentOpen(true)}
            >
              {t('Document ဖိုင်အပ်လုဒ်လုပ်ရန်')}
            </button>
          ) : undefined
        }
      />

      <WorkflowTrail
        active={2}
        note={t('အမှုဖိုင်တစ်ခုကို ရွေးချယ်ပြီး ၎င်းနှင့် ချိတ်ဆက်ထားသော Document များကို ဤနေရာတွင် မှတ်ပုံတင်၊ ကြည့်ရှုနိုင်ပါသည်။')}
      />

      <DocumentListPanel roleCode={roleCode} reloadSignal={reloadSignal} />

      <CreateDocumentDialog
        open={createDocumentOpen}
        onClose={() => setCreateDocumentOpen(false)}
        onCreated={refreshList}
      />

      <p className="case-page-footer">
        {COPY.scopeProtected}{' '}
        {t('ရက်စွဲ စစ်ထုတ်မှုများကို UTC YYYY-MM-DD ဖြင့် ပို့ပြီး ဖော်ပြချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။')}
      </p>
    </>
  );
}
