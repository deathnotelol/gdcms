import { useState } from 'react';

import { Badge, PageHeader, Tabs, type BadgeVariant } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { COPY, t } from '../../lib/i18n';
import { formatRoleLabel } from '../../lib/navigation';
import { canPerformRoutineStep6 } from '../../lib/step6';
import { IncomingLetterListPanel } from '../../components/documents/IncomingLetterListPanel';
import { DocumentListPanel } from '../../components/documents/DocumentListPanel';
import { CreateIncomingLetterDialog } from '../../components/documents/IncomingLetterForms';
import { CreateDocumentDialog } from '../../components/documents/DocumentForms';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';

type DocumentsTab = 'letters' | 'documents';

function roleBadgeVariant(roleCode: string | null | undefined): BadgeVariant {
  if (roleCode === 'system_administrator') return 'warning';
  if (roleCode === 'executive_officer') return 'accent';
  if (canPerformRoutineStep6(roleCode)) return 'brand';
  return 'info';
}

export function DocumentsPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const [tab, setTab] = useState<DocumentsTab>('letters');
  const [reloadSignal, setReloadSignal] = useState(0);
  const [createLetterOpen, setCreateLetterOpen] = useState(false);
  const [createDocumentOpen, setCreateDocumentOpen] = useState(false);

  const canMutate = canPerformRoutineStep6(roleCode);

  function refreshAll() {
    setReloadSignal((value) => value + 1);
  }

  return (
    <>
      <PageHeader
        eyebrow={t('စာရွက်စာတမ်း ထိန်းချုပ်မှု · UI အဆင့် ၄')}
        title={t('အဝင်စာများနှင့် စာရွက်စာတမ်းများ')}
        description={t(
          'Incoming Letters နှင့် Documents ကို မှတ်ပုံတင်၊ လမ်းကြောင်းခွဲ၊ Status ပြောင်းလဲပြီး မပြောင်းလဲနိုင်သော Version မှတ်တမ်းများကို စီမံပါ။ Classification နှင့် Scope စည်းမျဉ်းအားလုံးကို ဆာဗာမှ အတည်ပြုပါသည်။',
        )}
        actions={
          <>
            <Badge variant={roleBadgeVariant(roleCode)}>{formatRoleLabel(roleCode)}</Badge>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setCreateDocumentOpen(true)}
              disabled={!canMutate}
              title={!canMutate ? t('ဤ Role အတွက် ပုံမှန် Document လုပ်ဆောင်ချက်များ ခွင့်မပြုပါ။') : undefined}
            >
              {t('Document ဖိုင်အပ်လုဒ်လုပ်ရန်')}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => setCreateLetterOpen(true)}
              disabled={!canMutate}
              title={!canMutate ? t('ဤ Role အတွက် ပုံမှန် Incoming Letter လုပ်ဆောင်ချက်များ ခွင့်မပြုပါ။') : undefined}
            >
              {t('Incoming Letter မှတ်ပုံတင်ရန်')}
            </button>
          </>
        }
      />

      <WorkflowTrail
        active={2}
        note={t('အမှုဖိုင်ကို ရွေးပြီးနောက် စာရွက်စာတမ်းများကို Document Archive တွင် ရှာနိုင်ပါသည်။')}
      />

      <Tabs
        items={[
          { id: 'letters', label: t('အဝင်စာများ') },
          { id: 'documents', label: t('စာရွက်စာတမ်းများ') },
        ]}
        active={tab}
        onChange={setTab}
        ariaLabel={t('Incoming Letters နှင့် Documents ကဏ္ဍများ')}
      />

      <div className="case-tab-panel" hidden={tab !== 'letters'}>
        <IncomingLetterListPanel roleCode={roleCode} reloadSignal={reloadSignal} />
      </div>
      <div className="case-tab-panel" hidden={tab !== 'documents'}>
        <DocumentListPanel roleCode={roleCode} reloadSignal={reloadSignal} />
      </div>

      <CreateIncomingLetterDialog open={createLetterOpen} onClose={() => setCreateLetterOpen(false)} onCreated={refreshAll} />
      <CreateDocumentDialog open={createDocumentOpen} onClose={() => setCreateDocumentOpen(false)} onCreated={refreshAll} />

      <p className="case-page-footer">
        {COPY.scopeProtected} {t('ရက်စွဲ စစ်ထုတ်မှုများကို UTC YYYY-MM-DD ဖြင့် ပို့ပြီး ဖော်ပြချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။')}
      </p>
    </>
  );
}
