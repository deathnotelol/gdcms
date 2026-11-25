import { t } from '../../lib/i18n';
import { useState } from 'react';

import { Alert, Badge, PageHeader, Tabs } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useOrganizationDirectory } from '../../hooks/useOrganizationDirectory';
import { DepartmentAssignmentsPanel } from './DepartmentAssignmentsPanel';
import { MappingsPanel } from './MappingsPanel';
import { RequestsPanel } from './RequestsPanel';
import { SectionAssignmentsPanel } from './SectionAssignmentsPanel';
import { StructurePanel } from './StructurePanel';

type OrganizationTab =
  | 'structure'
  | 'department-assignments'
  | 'section-assignments'
  | 'mappings'
  | 'requests';

export function OrganizationPage() {
  const { hasRole, session } = useAuth();
  const isAdmin = hasRole('system_administrator');
  const isAssistantSecretary = hasRole('assistant_secretary');
  const canManageSections = isAdmin || isAssistantSecretary;
  const directory = useOrganizationDirectory({
    enabled:
      canManageSections ||
      hasRole('officer') ||
      hasRole('staff') ||
      hasRole('executive_officer'),
    isAdmin,
    isAssistantSecretary,
    scopeDepartmentId: session?.user.departmentId ?? null,
  });
  const [tab, setTab] = useState<OrganizationTab>(
    canManageSections ? 'structure' : 'department-assignments',
  );

  const tabs = [
    ...(canManageSections
      ? ([
          { id: 'structure', label: t("ဌာနများနှင့် ဌာနခွဲများ") },
        ] as const)
      : []),
    { id: 'department-assignments', label: t("ဌာန တာဝန်ခွဲဝေမှုများ") },
    { id: 'section-assignments', label: t("ဌာနခွဲ တာဝန်ခွဲဝေမှုများ") },
    { id: 'mappings', label: t("လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှုများ") },
    { id: 'requests', label: t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက်များ") },
  ] as Array<{ id: OrganizationTab; label: string }>;

  return (
    <>
      <PageHeader
        eyebrow={t("ဖွဲ့စည်းပုံ အဆင့် 2")}
        title={t("ဖွဲ့စည်းပုံနှင့် တာဝန်ခွဲဝေမှု")}
        description={t("ဌာနများ၊ ဌာနခွဲများ၊ တာဝန်ခွဲဝေမှု မှတ်တမ်းများ၊ လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှုများနှင့် တောင်းဆိုမှု လုပ်ငန်းစဉ်တို့ကို နယ်နိမိတ်သတ်မှတ်ထားသော လုပ်ငန်းခွင်တစ်ခုတွင် စီမံဆောင်ရွက်ပါ။")}
        actions={
          <Badge variant={isAdmin ? 'danger' : isAssistantSecretary ? 'accent' : 'info'}>
            {isAdmin
              ? t("စီမံအုပ်ချုပ်ရေး ကိရိယာများ ပြသထားသည်")
              : isAssistantSecretary
                ? t("ဌာနအတွင်း စီမံခန့်ခွဲခွင့် ပြသထားသည်")
                : t("နယ်နိမိတ်အတွင်း ဖတ်ရှုမှုနှင့် တောင်းဆိုမှုများ")}
          </Badge>
        }
      />

      {isAssistantSecretary ? (
        <Alert variant="info" title={t("လက်ထောက်အတွင်းရေးမှူး နယ်နိမိတ်")}>
          {t("သင့်ဌာနအတွင်းရှိ ဌာနခွဲများကိုသာ ဖန်တီး၊ ပြင်ဆင်နှင့် အသက်ဝင်/အသက်မဝင် ပြုလုပ်နိုင်ပါသည်။ ဌာနပြောင်းလဲမှုကို ဆာဗာမှ ပိတ်ဆို့ထားပါသည်။")}</Alert>
      ) : !isAdmin ? (
        <Alert variant="info" title={t("နယ်နိမိတ်အတွင်း မြင်ကွင်း")}>
          {t("တာဝန်ခွဲဝေမှုနှင့် တောင်းဆိုမှု မြင်ကွင်းများကို ဆာဗာမှ သင့်ဌာန နယ်နိမိတ်အတွင်းသာ ကန့်သတ်ထားပါသည်။")}</Alert>
      ) : null}

      <Tabs
        items={tabs}
        active={tab}
        onChange={setTab}
        ariaLabel={t("ဖွဲ့စည်းပုံ လုပ်ငန်းခွင် ကဏ္ဍများ")}
      />

      {tab === 'structure' && canManageSections ? (
        <StructurePanel
          directory={directory}
          isAssistantSecretary={isAssistantSecretary}
          departmentId={session?.user.departmentId ?? null}
        />
      ) : null}
      {tab === 'department-assignments' ? (
        <DepartmentAssignmentsPanel directory={directory} />
      ) : null}
      {tab === 'section-assignments' ? (
        <SectionAssignmentsPanel directory={directory} />
      ) : null}
      {tab === 'mappings' ? <MappingsPanel directory={directory} /> : null}
      {tab === 'requests' ? <RequestsPanel directory={directory} /> : null}
    </>
  );
}
