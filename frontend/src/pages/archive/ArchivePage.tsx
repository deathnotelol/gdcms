import { PageHeader } from '../../components/ui';
import { Step6ScopeNotice } from '../../components/documents/Step6Bits';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';
import { DocumentListPanel } from '../../components/documents/DocumentListPanel';
import { useAuth } from '../../context/AuthContext';
import { COPY, t } from '../../lib/i18n';
import { canPerformRoutineStep6 } from '../../lib/step6';
import { formatRoleLabel } from '../../lib/navigation';

/**
 * Dedicated Document Search workspace. It deliberately reuses the same
 * scope-filtered Document list as the Documents page; no new workflow is
 * introduced and the server remains authoritative for access.
 */
export function ArchivePage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;

  if (!session) {
    return null;
  }

  return (
    <>
      <PageHeader
        eyebrow={t('စာရွက်စာတမ်း မော်ကွန်း')}
        title={t('စာရွက်စာတမ်း ရှာဖွေမှု')}
        description={t(
          'အမှုနံပါတ်၊ အမှုဖိုင်နံပါတ်၊ ခေါင်းစဉ် သို့မဟုတ် မူရင်းဖိုင်အမည်ဖြင့် စာရွက်စာတမ်းများကို ရှာပါ။ ရလဒ်များကို ဖွင့်၍ Version မှတ်တမ်းကို ကြည့်ရှုနိုင်ပါသည်။',
        )}
        actions={<span className="badge badge-info">{formatRoleLabel(roleCode)}</span>}
      />

      <WorkflowTrail
        active={2}
        note={t('အမှုဖိုင်ကို ရွေးပြီးနောက် စာရွက်စာတမ်းများကို Document Archive တွင် ရှာနိုင်ပါသည်။')}
      />

      <Step6ScopeNotice roleCode={roleCode} />

      {!canPerformRoutineStep6(roleCode) ? (
        <p className="case-helper-text">
          {t('ဤအကောင့်အတွက် ဖတ်ရှုရုံသာ မြင်ကွင်းဖြစ်ပါသည်။ တင်သွင်းခြင်းနှင့် ပြင်ဆင်ခြင်း လုပ်ဆောင်ချက်များ မပါဝင်ပါ။')}
        </p>
      ) : null}

      <DocumentListPanel roleCode={roleCode} reloadSignal={0} />

      <p className="case-page-footer">
        {COPY.scopeProtected}{' '}
        {t('ရက်စွဲ စစ်ထုတ်မှုများကို UTC YYYY-MM-DD ဖြင့် ပို့ပြီး ဖော်ပြချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။')}
      </p>
    </>
  );
}
