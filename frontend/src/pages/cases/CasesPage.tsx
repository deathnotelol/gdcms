import { useCallback, useState } from 'react';

import {
  Badge,
  Icon,
  PageHeader,
  type BadgeVariant,
} from '../../components/ui';
import {
  CaseListPanel,
  type CaseListSummary,
} from '../../components/cases/CaseListPanel';
import { ScopeNote } from '../../components/organization/OrganizationBits';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';
import { CreateCaseDialog } from '../../components/cases/CaseForms';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../lib/i18n';
import { canManageCases } from '../../lib/case-management';
import { formatRoleLabel } from '../../lib/navigation';

const EMPTY_SUMMARY: CaseListSummary = {
  total: null,
  visible: null,
  page: null,
  totalPages: null,
};

function roleBadgeVariant(roleCode: string | null | undefined): BadgeVariant {
  if (roleCode === 'system_administrator') {
    return 'warning';
  }
  if (roleCode === 'executive_officer') {
    return 'accent';
  }
  return canManageCases(roleCode) ? 'brand' : 'info';
}

export function CasesPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const [reloadSignal, setReloadSignal] = useState(0);
  const [caseSummary, setCaseSummary] = useState<CaseListSummary>(EMPTY_SUMMARY);
  const [createCaseOpen, setCreateCaseOpen] = useState(false);

  const manager = canManageCases(roleCode);

  const handleCaseSummary = useCallback((summary: CaseListSummary) => {
    setCaseSummary(summary);
  }, []);

  function refreshList() {
    setReloadSignal((value) => value + 1);
  }

  const kpis = [
    {
      label: t('စုစုပေါင်း အမှုများ'),
      value: caseSummary.total,
      icon: 'cases' as const,
      tone: 'navy',
    },
    {
      label: t('လက်ရှိ စာမျက်နှာတွင် ပြသသည်'),
      value: caseSummary.visible,
      icon: 'inbox' as const,
      tone: 'blue',
    },
    {
      label: t('စာမျက်နှာ'),
      value:
        caseSummary.page === null ||
        caseSummary.totalPages === null ||
        caseSummary.totalPages === 0
          ? null
          : `${caseSummary.page} / ${caseSummary.totalPages}`,
      icon: 'dashboard' as const,
      tone: 'slate',
    },
  ];

  return (
    <div className="org-workspace org-workspace-exec case-workspace">
      <PageHeader
        eyebrow={t('အမှု လုပ်ငန်းခွင်')}
        title={t('အမှု စီမံခန့်ခွဲမှု')}
        description={t('အမှုကို မှတ်ပုံတင်၊ တာဝန်ခွဲဝေ၊ အခြေအနေ ပြောင်းလဲပြီး အမှုဆိုင်ရာ မှတ်တမ်းများကို စီမံပါ။')}
        variant="workspace"
        actions={
          <>
            <Badge variant={roleBadgeVariant(roleCode)}>
              {formatRoleLabel(roleCode)}
            </Badge>
            {manager ? (
              <button
                type="button"
                className="button button-primary"
                onClick={() => setCreateCaseOpen(true)}
              >
                {t('အမှုအသစ် မှတ်ပုံတင်ရန်')}
              </button>
            ) : null}
          </>
        }
      />

      <WorkflowTrail
        active={0}
        note={
          manager
            ? t('အမှုကို ရွေးပြီးနောက် အသေးစိတ်မှတ်တမ်းနှင့် ဆက်စပ်ဖိုင်များကို ကြည့်ရှုနိုင်ပါသည်။')
            : t('မိမိတာဝန်ခံထားသော အမှုများသာ ပြသပါသည်။')
        }
      />

      <ScopeNote variant="workspace">
        {t('ဝင်ရောက်ခွင့်နှင့် လုပ်ငန်းစဉ် စည်းမျဉ်းများကို ဆာဗာမှ အတည်ပြုပါသည်။')}
      </ScopeNote>

      <section
        className="org-exec-kpis case-kpis"
        aria-label={t('အမှု အကျဉ်းချုပ် ကိန်းဂဏန်းများ')}
      >
        {kpis.map((kpi) => (
          <article className={`org-exec-kpi org-exec-kpi-${kpi.tone}`} key={kpi.label}>
            <span className="org-exec-kpi-icon" aria-hidden="true">
              <Icon name={kpi.icon} size={18} />
            </span>
            <div className="org-exec-kpi-body">
              <span className="org-exec-kpi-label">{kpi.label}</span>
              <strong>{kpi.value ?? '—'}</strong>
            </div>
          </article>
        ))}
      </section>

      <CaseListPanel
        roleCode={roleCode}
        userId={session?.user.id}
        reloadSignal={reloadSignal}
        onSummaryChange={handleCaseSummary}
      />

      <CreateCaseDialog
        open={createCaseOpen}
        onClose={() => setCreateCaseOpen(false)}
        onCreated={refreshList}
      />
    </div>
  );
}
