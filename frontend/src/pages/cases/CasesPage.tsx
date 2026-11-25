import { t } from '../../lib/i18n';
import { useState } from 'react';

import {
  Badge,
  PageHeader,
  Tabs,
  type BadgeVariant,
} from '../../components/ui';
import {
  CaseFileListPanel,
} from '../../components/cases/CaseFileListPanel';
import { CaseListPanel } from '../../components/cases/CaseListPanel';
import { CaseScopeNotice } from '../../components/cases/CaseBits';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';
import {
  CreateCaseDialog,
  CreateCaseFileDialog,
} from '../../components/cases/CaseForms';
import { useAuth } from '../../context/AuthContext';
import { COPY } from '../../lib/i18n';
import {
  canCreateCaseFiles,
  canManageCases,
  caseRoleContext,
} from '../../lib/case-management';
import { formatRoleLabel } from '../../lib/navigation';

type CasesTab = 'cases' | 'files';

function roleBadgeVariant(roleCode: string | null | undefined): BadgeVariant {
  if (roleCode === 'system_administrator') {
    return 'warning';
  }
  if (roleCode === 'executive_officer') {
    return 'accent';
  }
  if (canManageCases(roleCode)) {
    return 'brand';
  }
  return 'info';
}

export function CasesPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const userId = session?.user.id;
  const [tab, setTab] = useState<CasesTab>('cases');
  const [reloadSignal, setReloadSignal] = useState(0);
  const [createCaseOpen, setCreateCaseOpen] = useState(false);
  const [createFileOpen, setCreateFileOpen] = useState(false);
  const [createFileCaseId, setCreateFileCaseId] = useState<number | null>(null);

  const manager = canManageCases(roleCode);
  const fileCreator = canCreateCaseFiles(roleCode);
  const context = caseRoleContext(roleCode);

  function refreshAll() {
    setReloadSignal((value) => value + 1);
  }

  function openCreateFile(caseId?: number | null) {
    setCreateFileCaseId(caseId ?? null);
    setCreateFileOpen(true);
  }

  return (
    <>
      <PageHeader
        eyebrow={t("အမှု စီမံခန့်ခွဲမှု · UI အဆင့် ၃")}
        title={t("အမှုများနှင့် အမှုဖိုင်များ")}
        description={t("အမှုများကို မှတ်ပုံတင်၊ တာဝန်ခွဲဝေ၊ အခြေအနေ ပြောင်းလဲပြီး အမှုဖိုင်များကို ခြေရာခံပါ။ ဝင်ရောက်ခွင့်နှင့် လုပ်ငန်းစဉ် စည်းမျဉ်းအားလုံးကို ဆာဗာမှ အတည်ပြုပါသည်။")}
        actions={
          <>
            <Badge variant={roleBadgeVariant(roleCode)}>
              {formatRoleLabel(roleCode)}
            </Badge>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => openCreateFile()}
              disabled={!fileCreator}
              title={fileCreator ? undefined : context.title}
            >
              {t('အမှုဖိုင် ထည့်သွင်းရန်')}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => setCreateCaseOpen(true)}
              disabled={!manager}
              title={manager ? undefined : context.title}
            >
              {t("အမှုအသစ် မှတ်ပုံတင်ရန်")}</button>
          </>
        }
      />

      <WorkflowTrail
        active={tab === 'cases' ? 0 : 1}
        note={
          manager
            ? t('အမှုကို ရွေးပြီးနောက် အမှုဖိုင်များကို ဤနေရာတွင် ဖွင့်နိုင်ပါသည်။')
            : t('မိမိတာဝန်ခံထားသော အမှုများသာ ပြသပါသည်။')
        }
      />

      <CaseScopeNotice roleCode={roleCode} />

      <Tabs
        items={[
          { id: 'cases', label: t("အမှုများ") },
          { id: 'files', label: t("အမှုဖိုင်များ") },
        ]}
        active={tab}
        onChange={setTab}
        ariaLabel={t("အမှု စီမံခန့်ခွဲမှု ကဏ္ဍများ")}
      />

      <div className="case-tab-panel" hidden={tab !== 'cases'}>
        <CaseListPanel
          roleCode={roleCode}
          userId={userId}
          reloadSignal={reloadSignal}
          onCreateFile={(caseId) => openCreateFile(caseId)}
        />
      </div>
      <div className="case-tab-panel" hidden={tab !== 'files'}>
        <CaseFileListPanel
          roleCode={roleCode}
          userId={userId}
          reloadSignal={reloadSignal}
          onCreateFile={() => openCreateFile()}
        />
      </div>

      <CreateCaseDialog
        open={createCaseOpen}
        onClose={() => setCreateCaseOpen(false)}
        onCreated={refreshAll}
      />
      <CreateCaseFileDialog
        open={createFileOpen}
        defaultCaseId={createFileCaseId}
        onClose={() => setCreateFileOpen(false)}
        onCreated={refreshAll}
      />

      <p className="case-page-footer">
        {COPY.scopeProtected} {t("ရက်စွဲ စစ်ထုတ်မှုများကို UTC YYYY-MM-DD ဖြင့် ပို့ပြီး ဖော်ပြချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။")}</p>
    </>
  );
}
