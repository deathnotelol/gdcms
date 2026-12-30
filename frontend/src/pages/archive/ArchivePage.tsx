import { PageHeader } from '../../components/ui';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';
import { DocumentListPanel } from '../../components/documents/DocumentListPanel';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../lib/i18n';

/**
 * Dedicated Document Search workspace. It deliberately reuses the same
 * scope-filtered Document list as the Documents workspace; no new workflow is
 * introduced and the server remains authoritative for access.
 */
export function ArchivePage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;

  if (!session) {
    return null;
  }

  return (
    <div className="archive-search-workspace">
      <PageHeader
        eyebrow={t('စာရွက်စာတမ်း မော်ကွန်း')}
        title={t('စာရွက်စာတမ်း ရှာဖွေမှု')}
        description={t(
          'အမှုနံပါတ်၊ အမှုဖိုင်နံပါတ်၊ ခေါင်းစဉ် သို့မဟုတ် မူရင်းဖိုင်အမည်ဖြင့် စာရွက်စာတမ်းများကို ရှာပါ။ ရလဒ်များကို ဖွင့်၍ Version မှတ်တမ်းကို ကြည့်ရှုနိုင်ပါသည်။',
        )}
        variant="workspace"
      />

      <WorkflowTrail active={2} />

      <DocumentListPanel roleCode={roleCode} reloadSignal={0} mode="search" />

      <p className="case-page-footer">
        {t('ရက်စွဲ စစ်ထုတ်မှုများကို UTC YYYY-MM-DD ဖြင့် ပို့ပြီး ဖော်ပြချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။')}
      </p>
    </div>
  );
}
