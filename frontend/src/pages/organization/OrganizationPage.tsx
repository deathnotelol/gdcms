import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { Alert, Icon, PageHeader, Tabs, type TabItem } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useOrganizationDirectory } from '../../hooks/useOrganizationDirectory';
import { t } from '../../lib/i18n';
import {
  getNavItem,
  ORGANIZATION_WORKSPACES,
  type OrganizationWorkspaceId,
} from '../../lib/navigation';
import {
  assignmentRequestsApi,
  userSectionAssignmentsApi,
} from '../../services/organizationApi';
import { DepartmentAssignmentsPanel } from './DepartmentAssignmentsPanel';
import { MappingsPanel } from './MappingsPanel';
import { RequestsPanel } from './RequestsPanel';
import { SectionAssignmentsPanel } from './SectionAssignmentsPanel';
import { StructurePanel } from './StructurePanel';

type ExecutiveTabId = 'structure' | OrganizationWorkspaceId;

function useOrganizationOverview(enabled: boolean, refreshKey: string) {
  const [assignedStaff, setAssignedStaff] = useState<number | null>(null);
  const [pendingRequests, setPendingRequests] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      setAssignedStaff(null);
      setPendingRequests(null);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    async function loadAssignedStaff(): Promise<void> {
      try {
        const first = await userSectionAssignmentsApi.list(
          { page: 1, limit: 100 },
          controller.signal,
        );
        const pages = Math.max(1, first.pagination.totalPages);
        const remaining = await Promise.all(
          Array.from({ length: pages - 1 }, (_, index) =>
            userSectionAssignmentsApi.list(
              { page: index + 2, limit: 100 },
              controller.signal,
            ),
          ),
        );
        if (!active || controller.signal.aborted) {
          return;
        }
        const userIds = new Set<number>();
        for (const response of [first, ...remaining]) {
          for (const assignment of response.data) {
            if (assignment.is_active) {
              userIds.add(assignment.user_id);
            }
          }
        }
        setAssignedStaff(userIds.size);
      } catch {
        if (active && !controller.signal.aborted) {
          setAssignedStaff(null);
        }
      }
    }

    async function loadPendingRequests(): Promise<void> {
      try {
        const response = await assignmentRequestsApi.list(
          { status: 'pending', page: 1, limit: 1 },
          controller.signal,
        );
        if (active && !controller.signal.aborted) {
          setPendingRequests(response.pagination.total);
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setPendingRequests(null);
        }
      }
    }

    void Promise.allSettled([loadAssignedStaff(), loadPendingRequests()]);

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, refreshKey]);

  return { assignedStaff, pendingRequests };
}

export function OrganizationPage() {
  const { hasRole, session } = useAuth();
  const organization = getNavItem('organization');
  const isAdmin = hasRole('system_administrator');
  const isAssistantSecretary = hasRole('assistant_secretary');
  const [activeTab, setActiveTab] = useState<ExecutiveTabId | null>(null);
  const [overviewToken, setOverviewToken] = useState(0);

  const workspaces = useMemo(
    () =>
      ORGANIZATION_WORKSPACES.filter((workspace) =>
        hasRole(...workspace.roles),
      ),
    [hasRole],
  );

  const structureWorkspace = workspaces.find(
    (workspace) => workspace.id === 'departments-sections',
  );
  const canViewAny = workspaces.length > 0;

  const directory = useOrganizationDirectory({
    enabled: canViewAny,
    isAdmin,
    isAssistantSecretary,
    scopeDepartmentId: session?.user.departmentId ?? null,
  });
  const { assignedStaff, pendingRequests } = useOrganizationOverview(
    canViewAny,
    String(overviewToken),
  );
  const pendingCount = pendingRequests;

  const tabs = useMemo<TabItem<ExecutiveTabId>[]>(() => {
    const items: TabItem<ExecutiveTabId>[] = [];
    if (structureWorkspace) {
      items.push({
        id: 'structure',
        label: t('ဖွဲ့စည်းပုံနှင့် ဌာနခွဲများ'),
      });
    }
    for (const workspace of workspaces) {
      if (workspace.id === 'departments-sections') {
        continue;
      }
      items.push({
        id: workspace.id,
        label:
          workspace.id === 'assistant-secretary-mappings'
            ? t('အတွင်းရေးမှူး သတ်မှတ်မှုများ')
            : workspace.label,
        count:
          workspace.id === 'assignment-requests' && pendingCount !== null
            ? pendingCount
            : undefined,
      });
    }
    return items;
  }, [structureWorkspace, workspaces, pendingCount]);

  const effectiveTab =
    activeTab && tabs.some((tab) => tab.id === activeTab)
      ? activeTab
      : tabs[0]?.id ?? 'structure';

  const activeWorkspace = workspaces.find(
    (workspace) =>
      workspace.id ===
      (effectiveTab === 'structure' ? 'departments-sections' : effectiveTab),
  );

  const kpis = [
    {
      label: t('ဌာနများ'),
      value: directory.loading ? null : directory.departments.length,
      icon: 'organization' as const,
      tone: 'navy',
    },
    {
      label: t('အသက်ဝင် ဌာနခွဲများ'),
      value: directory.loading
        ? null
        : directory.sections.filter((section) => section.is_active).length,
      icon: 'roles' as const,
      tone: 'blue',
    },
    {
      label: t('တာဝန်ခွဲဝေ ဝန်ထမ်း'),
      value: assignedStaff,
      icon: 'users' as const,
      tone: 'slate',
    },
    {
      label: t('ဆိုင်းငံ့ တောင်းဆိုချက်များ'),
      value: pendingRequests,
      icon: 'inbox' as const,
      tone: 'amber',
    },
  ];

  function renderPanel(): ReactNode {
    if (effectiveTab === 'structure') {
      return (
        <StructurePanel
          directory={directory}
          isAssistantSecretary={isAssistantSecretary}
          departmentId={session?.user.departmentId ?? null}
          canManageSections={isAdmin || isAssistantSecretary}
          canManageDepartments={isAdmin}
        />
      );
    }
    switch (effectiveTab) {
      case 'department-assignments':
        return <DepartmentAssignmentsPanel directory={directory} />;
      case 'section-assignments':
        return <SectionAssignmentsPanel directory={directory} />;
      case 'assistant-secretary-mappings':
        return <MappingsPanel directory={directory} />;
      case 'assignment-requests':
        return <RequestsPanel directory={directory} />;
      default:
        return null;
    }
  }

  return (
    <div className="org-workspace org-workspace-exec">
      <PageHeader
        eyebrow={t("ဖွဲ့စည်းပုံ အဆင့် 2")}
        title={organization.label}
        description={organization.description}
        actions={
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={() => {
              directory.reload();
              setOverviewToken((token) => token + 1);
            }}
          >
            <Icon name="refresh" size={15} />
            {t("လမ်းညွှန်ချက် ပြန်လည်တင်ရန်")}
          </button>
        }
        variant="workspace"
      />

      {isAssistantSecretary ? (
        <div className="workspace-context">
          <Alert
            variant="info"
            density="compact"
            title={t("လက်ထောက်အတွင်းရေးမှူး နယ်နိမိတ်")}
          >
            {t("သင့်ဌာနအတွင်းရှိ ဌာနခွဲများကိုသာ ဖန်တီး၊ ပြင်ဆင်နှင့် အသက်ဝင်/အသက်မဝင် ပြုလုပ်နိုင်ပါသည်။ ဌာနပြောင်းလဲမှုကို ဆာဗာမှ ပိတ်ဆို့ထားပါသည်။")}
          </Alert>
        </div>
      ) : !isAdmin ? (
        <div className="workspace-context">
          <Alert
            variant="info"
            density="compact"
            title={t("နယ်နိမိတ်အတွင်း မြင်ကွင်း")}
          >
            {t("တာဝန်ခွဲဝေမှုနှင့် တောင်းဆိုမှု မြင်ကွင်းများကို ဆာဗာမှ သင့်ဌာန နယ်နိမိတ်အတွင်းသာ ကန့်သတ်ထားပါသည်။")}
          </Alert>
        </div>
      ) : null}

      <section
        className="org-exec-kpis"
        aria-label={t('အကျဉ်းချုပ် ကိန်းဂဏန်းများ')}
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

      {tabs.length ? (
        <>
          <Tabs
            items={tabs}
            active={effectiveTab}
            onChange={(id) => setActiveTab(id)}
            ariaLabel={t('ဖွဲ့စည်းပုံ မြင်ကွင်းများ')}
          />

          <section
            className="org-exec-panel"
            aria-label={activeWorkspace?.label ?? organization.label}
          >
            <div className="org-exec-panel-head">
              <div>
                <h2>
                  {effectiveTab === 'structure'
                    ? t('ဖွဲ့စည်းပုံနှင့် ဌာနခွဲများ')
                    : activeWorkspace?.label ?? organization.label}
                </h2>
                <p>{activeWorkspace?.description ?? organization.description}</p>
              </div>
            </div>
            {renderPanel()}
          </section>
        </>
      ) : null}
    </div>
  );
}
