import { useState } from 'react';

import { PageHeader } from '../../components/ui';
import { IncomingLetterListPanel } from '../../components/documents/IncomingLetterListPanel';
import { CreateIncomingLetterDialog } from '../../components/documents/IncomingLetterForms';
import { useAuth } from '../../context/AuthContext';
import { COPY, t } from '../../lib/i18n';
import { canPerformRoutineStep6 } from '../../lib/step6';

export function IncomingLettersPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const [reloadSignal, setReloadSignal] = useState(0);
  const [createLetterOpen, setCreateLetterOpen] = useState(false);
  const canMutate = canPerformRoutineStep6(roleCode);

  function refreshList() {
    setReloadSignal((value) => value + 1);
  }

  return (
    <>
      <PageHeader
        eyebrow={t('စာရွက်စာတမ်း ထိန်းချုပ်မှု')}
        title={t('အဝင်စာများ')}
        description={t('လက်ခံရရှိသော အဝင်စာများကို မှတ်ပုံတင်ပြီး သက်ဆိုင်ရာဌာန၊ ဌာနခွဲနှင့် အမှုသို့ ချိတ်ဆက်၍ လုပ်ငန်းလမ်းကြောင်း သတ်မှတ်နိုင်ပါသည်။')}
        actions={
          canMutate ? (
            <button
              type="button"
              className="button button-primary"
              onClick={() => setCreateLetterOpen(true)}
            >
              {t('Incoming Letter မှတ်ပုံတင်ရန်')}
            </button>
          ) : undefined
        }
      />

      <IncomingLetterListPanel roleCode={roleCode} reloadSignal={reloadSignal} />

      <CreateIncomingLetterDialog
        open={createLetterOpen}
        onClose={() => setCreateLetterOpen(false)}
        onCreated={refreshList}
      />

      <p className="case-page-footer">
        {COPY.scopeProtected}{' '}
        {t('ရက်စွဲ စစ်ထုတ်မှုများကို UTC YYYY-MM-DD ဖြင့် ပို့ပြီး ဖော်ပြချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။')}
      </p>
    </>
  );
}
