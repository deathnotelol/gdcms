import { COPY, localizeMap, t } from '../../lib/i18n';
import { useEffect, useMemo, useState } from 'react';

import { ActiveBadge } from '../../components/organization/DomainBadges';
import {
  DepartmentPicker,
  DetailGrid,
  PageSection,
  ReadOnlyNotice,
  ScopeNote,
} from '../../components/organization/OrganizationBits';
import {
  Alert,
  Badge,
  ConfirmDialog,
  DataTable,
  ErrorNotice,
  Field,
  FilterBar,
  Icon,
  Modal,
  PageHeader,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import type { OrganizationDirectory } from '../../hooks/useOrganizationDirectory';
import { formatUtcDateTime } from '../../lib/date';
import { departmentLabel } from '../../lib/organization';
import { formatRoleLabel } from '../../lib/navigation';
import {
  sectionsApi,
  userSectionAssignmentsApi,
} from '../../services/organizationApi';
import { rolesApi } from '../../services/usersApi';
import type { Department, Section } from '../../types/organization';

interface StaffingCount {
  staff: number;
  officers: number;
}

type StatusMode = 'activate' | 'deactivate';

const EMPTY_CREATE = {
  departmentId: '',
  name: '',
  code: '',
  description: '',
};

const EMPTY_EDIT = {
  name: '',
  code: '',
  description: '',
  reason: '',
};

export function StructurePanel({
  directory,
  isAssistantSecretary = false,
  departmentId = null,
}: {
  directory: OrganizationDirectory;
  isAssistantSecretary?: boolean;
  departmentId?: number | null;
}) {
  const { departments, sections, loading, error, reload } = directory;
  const { busy, error: actionError, run, clearError } = useAction();

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE);
  const [editing, setEditing] = useState<Section | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_EDIT);
  const [statusAction, setStatusAction] = useState<{
    section: Section;
    mode: StatusMode;
  } | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [detail, setDetail] = useState<Section | null>(null);
  const [departmentDetail, setDepartmentDetail] = useState<Department | null>(null);
  const [staffing, setStaffing] = useState<Record<number, StaffingCount> | null>(null);
  const [staffingToken, setStaffingToken] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [roleLabels, setRoleLabels] = useState<Record<number, string>>({});

  useEffect(() => {
    // Scoped roles cannot call the admin-only Roles endpoint. Their Department
    // projection has no nested user rows, so role labels are not needed.
    if (isAssistantSecretary) {
      setRoleLabels({});
      return undefined;
    }

    const controller = new AbortController();

    rolesApi
      .list(controller.signal)
      .then((roles) => {
        const labels: Record<number, string> = {};
        for (const role of roles) {
          labels[role.id] = formatRoleLabel(role.code);
        }
        setRoleLabels(labels);
      })
      .catch(() => {
        // Department user rows safely fall back to numeric Role IDs.
      });

    return () => controller.abort();
  }, [isAssistantSecretary]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setStaffing(null);

    async function loadStaffing(): Promise<void> {
      try {
        const first = await userSectionAssignmentsApi.list(
          { page: 1, limit: 100 },
          controller.signal,
        );
        const totalPages = Math.max(1, first.pagination.totalPages);
        const remaining = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            userSectionAssignmentsApi.list(
              { page: index + 2, limit: 100 },
              controller.signal,
            ),
          ),
        );

        if (!active || controller.signal.aborted) {
          return;
        }

        const counts: Record<number, StaffingCount> = {};
        for (const response of [first, ...remaining]) {
          for (const assignment of response.data) {
            if (!assignment.is_active || !assignment.section_id) {
              continue;
            }
            const current = counts[assignment.section_id] ?? {
              staff: 0,
              officers: 0,
            };
            if (assignment.user?.roleCode === 'staff') {
              current.staff += 1;
            }
            if (assignment.is_responsible_officer) {
              current.officers += 1;
            }
            counts[assignment.section_id] = current;
          }
        }
        setStaffing(counts);
      } catch {
        if (active && !controller.signal.aborted) {
          setStaffing(null);
        }
      }
    }

    void loadStaffing();

    return () => {
      active = false;
      controller.abort();
    };
  }, [staffingToken]);

  const filteredSections = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return sections.filter((section) => {
      const departmentMatch =
        !departmentFilter || String(section.department_id) === departmentFilter;
      const searchMatch =
        !needle ||
        section.name.toLowerCase().includes(needle) ||
        section.code.toLowerCase().includes(needle) ||
        (section.department?.name ?? '').toLowerCase().includes(needle);
      return departmentMatch && searchMatch;
    });
  }, [sections, search, departmentFilter]);

  const filteredDepartments = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) {
      return departments;
    }
    return departments.filter(
      (department) =>
        department.name.toLowerCase().includes(needle) ||
        department.code.toLowerCase().includes(needle),
    );
  }, [departments, search]);

  const managedDepartment: Department | null = isAssistantSecretary
    ? departments[0] ??
      (departmentId
        ? ({
            id: departmentId,
            name: t("လက်ရှိ ဌာန"),
            code: t("လက်ရှိ ဌာန"),
            unitType: 'department',
            isActive: true,
            createdAt: '',
            updatedAt: '',
            users: [],
          } as Department)
        : null)
    : null;

  function openCreate(): void {
    setCreateForm({
      ...EMPTY_CREATE,
      departmentId: isAssistantSecretary
        ? managedDepartment
          ? String(managedDepartment.id)
          : ''
        : departments[0]
          ? String(departments[0].id)
          : '',
    });
    setValidationError(null);
    clearError();
    setCreateOpen(true);
  }

  function openEdit(section: Section): void {
    setValidationError(null);
    setEditing(section);
    setEditForm({
      name: section.name,
      code: section.code,
      description: section.description ?? '',
      reason: '',
    });
    clearError();
  }

  function openStatus(section: Section, mode: StatusMode): void {
    setValidationError(null);
    setStatusAction({ section, mode });
    setStatusReason('');
    clearError();
  }

  async function submitCreate(): Promise<void> {
    const createDepartmentId = isAssistantSecretary
      ? managedDepartment?.id
      : Number(createForm.departmentId || 0);

    if (!createDepartmentId || !createForm.name.trim() || !createForm.code.trim()) {
      setValidationError(
        isAssistantSecretary
          ? t("အမည်နှင့် ကုဒ်ကို ဖြည့်သွင်းပါ။")
          : t("ဌာန၊ အမည်နှင့် ကုဒ်ကို ဖြည့်သွင်းပါ။"),
      );
      return;
    }
    setValidationError(null);
    const result = await run(
      () =>
        sectionsApi.create({
          department_id: createDepartmentId,
          name: createForm.name.trim(),
          code: createForm.code.trim(),
          ...(createForm.description.trim()
            ? { description: createForm.description.trim() }
            : {}),
        }),
      {
        title: t("ဌာနခွဲ ဖန်တီးပြီး"),
        message: t("ဝန်ထမ်း လိုအပ်ချက်များ ပြည့်မီသည်အထိ ဌာနခွဲအသစ်များသည် အသက်မဝင်သေးပါ။"),
      },
    );
    if (result) {
      setCreateOpen(false);
      reload();
      setStaffingToken((token) => token + 1);
    }
  }

  async function submitEdit(): Promise<void> {
    if (!editing) {
      return;
    }
    if (!editForm.name.trim() || !editForm.code.trim()) {
      setValidationError(t("အမည်နှင့် ကုဒ်ကို ဖြည့်သွင်းပါ။"));
      return;
    }
    if (!editForm.reason.trim()) {
      setValidationError(t("အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။"));
      return;
    }
    setValidationError(null);
    const result = await run(
      () =>
        sectionsApi.update(editing.id, {
          name: editForm.name.trim(),
          code: editForm.code.trim(),
          description: editForm.description.trim(),
          reason: editForm.reason.trim(),
        }),
      { title: t("ဌာနခွဲ ပြင်ဆင်ပြီး"), message: t("ပြင်ဆင်ချက်ကို စာရင်းစစ် မှတ်တမ်းတွင် မှတ်သားထားပါသည်။") },
    );
    if (result) {
      setEditing(null);
      setDetail((current) => (current?.id === result.id ? result : current));
      reload();
    }
  }

  async function submitStatus(): Promise<void> {
    if (!statusAction) {
      return;
    }
    if (!statusReason.trim()) {
      setValidationError(t("အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။"));
      return;
    }
    setValidationError(null);
    const { section, mode } = statusAction;
    const reason = statusReason.trim();
    const request =
      mode === 'activate'
        ? () => sectionsApi.activate(section.id, { reason })
        : () => sectionsApi.deactivate(section.id, { reason });
    const result = await run(request, {
      title: mode === 'activate' ? t("ဌာနခွဲ အသက်ဝင်ပြီး") : t("ဌာနခွဲ အသက်မဝင်ဖြစ်ပြီး"),
    });
    if (result) {
      setStatusAction(null);
      setDetail((current) => (current?.id === result.id ? result : current));
      reload();
      setStaffingToken((token) => token + 1);
    }
  }

  const detailStaffing =
    detail && staffing
      ? staffing[detail.id] ?? { staff: 0, officers: 0 }
      : null;

  return (
    <>
      <PageHeader
        eyebrow={t("ဖွဲ့စည်းပုံ အဆင့် 2")}
        title={t("ဌာနများနှင့် ဌာနခွဲများ")}
        description={
          isAssistantSecretary
            ? t("ဌာန အချက်အလက်၊ ဌာနခွဲ သက်တမ်းစဉ်နှင့် ဝန်ထမ်း ပြင်ဆင်မှုကို သင့်ဌာနအတွင်းတွင် စီမံဆောင်ရွက်ပါ။")
            : t("ဌာန အချက်အလက်၊ ဌာနခွဲ သက်တမ်းစဉ်နှင့် ဝန်ထမ်း ပြင်ဆင်မှုအတွက် စီမံအုပ်ချုပ်ရေး လမ်းညွှန်ချက်။")
        }
        actions={
          <ActiveBadge
            active={true}
            activeLabel={
              isAssistantSecretary
                ? t("ဌာနအတွင်း စီမံခန့်ခွဲခွင့် ပြသထားသည်")
                : t("စီမံအုပ်ချုပ်ရေး မြင်ကွင်း")
            }
            inactiveLabel=""
          />
        }
      />

      <ScopeNote>
        {isAssistantSecretary
          ? t("သင့်ဌာနအတွင်းရှိ ဌာနခွဲများကိုသာ ဖန်တီး၊ ပြင်ဆင်နှင့် အသက်ဝင်/အသက်မဝင် ပြုလုပ်နိုင်ပါသည်။ ဌာနပြောင်းလဲမှုကို ဆာဗာမှ ပိတ်ဆို့ထားပါသည်။")
          : t("ဌာနခွဲတစ်ခု၏ ဌာနသည် အမြဲတမ်း ဖြစ်ပါသည်။ ဖန်တီးခြင်း၊ ပြင်ဆင်ခြင်းနှင့် အခြေအနေ ပြောင်းလဲခြင်းတို့ကို စီမံအုပ်ချုပ်သူများသာ ဆောင်ရွက်နိုင်ပါသည်။ အကြောင်းပြချက်အားလုံးကို ဆာဗာမှ စာရင်းစစ် မှတ်တမ်းတွင် မှတ်သားပါသည်။")}
      </ScopeNote>

      <FilterBar
        actions={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setSearch('');
                setDepartmentFilter('');
              }}
              disabled={!search && !departmentFilter}
            >
              {t("စစ်ထုတ်မှုများ ရှင်းလင်းပါ")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={reload}
              disabled={loading}
            >
              <Icon name="refresh" size={15} />
              {t("လမ်းညွှန်ချက် ပြန်လည်တင်ရန်")}
            </button>
          </>
        }
      >
        <Field label={t("ရှာဖွေရန်")} htmlFor="structure-search" hint={t("အမည် သို့မဟုတ် ကုဒ်")}>
          <input
            id="structure-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("ဌာန သို့မဟုတ် ဌာနခွဲ ရှာဖွေရန်")}
          />
        </Field>
        {isAssistantSecretary ? null : (
          <Field label={t("ဌာန")} htmlFor="structure-department">
            <select
              id="structure-department"
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
            >
              <option value="">{t("ဌာနအားလုံး")}</option>
              {departments.map((department) => (
                <option value={String(department.id)} key={department.id}>
                  {department.code} — {department.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </FilterBar>

      <ErrorNotice error={error} onRetry={reload} />

      {loading ? (
        <TableSkeleton rows={5} columns={4} />
      ) : (
        <div className="org-stack">
          <PageSection
            title={t("ဌာနများ")}
            subtitle={t("ဖတ်ရှုရုံသာ မူလအချက်အလက်။ အသက်ဝင်သော ဌာနများသာ ပြသပါသည်။")}
          >
            <DataTable
              rowKey={(row) => row.id}
              data={filteredDepartments}
              columns={[
                {
                  key: 'name',
                  header: t("ဌာန"),
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{row.name}</strong>
                      <span className="cell-muted">{row.code}</span>
                    </div>
                  ),
                },
                {
                  key: 'unit',
                  header: t("ယူနစ် အမျိုးအစား"),
                  render: (row) => <BadgeText value={row.unitType} />,
                },
                {
                  key: 'status',
                  header: COPY.status,
                  render: (row) => <StatusBadge status={row.isActive} />,
                },
                {
                  key: 'users',
                  header: t("အသုံးပြုသူများ"),
                  align: 'right',
                  render: (row) => row.users.length,
                },
                {
                  key: 'actions',
                  header: COPY.actions,
                  align: 'right',
                  render: (row) => (
                    <div className="record-actions record-actions-right">
                      <button
                        type="button"
                        className="button button-view button-small"
                        onClick={() => setDepartmentDetail(row)}
                      >
                        <Icon name="eye" size={15} />
                        {COPY.view}
                      </button>
                    </div>
                  ),
                },
              ]}
              emptyTitle={t("ဌာန မတွေ့ပါ")}
              emptyDescription={t("လက်ရှိ စစ်ထုတ်မှုနှင့် ကိုက်ညီသော အသက်ဝင်ဌာန မရှိပါ။")}
            />
          </PageSection>

          <PageSection
            title={t("ဌာနခွဲများ")}
            subtitle={t("အမြဲတမ်း ဌာန၊ အခြေအနေနှင့် လက်ရှိ ဝန်ထမ်း အခြေအနေ မြင်ကွင်း။")}
            actions={
              <button
                type="button"
                className="button button-primary"
                onClick={openCreate}
                disabled={busy}
              >
                <Icon name="plus" size={15} />
                {t("ဌာနခွဲ အသစ်")}
              </button>
            }
          >
            <DataTable
              rowKey={(row) => row.id}
              data={filteredSections}
              columns={[
                {
                  key: 'section',
                  header: t("ဌာနခွဲ"),
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{row.name}</strong>
                      <span className="cell-muted">{row.code}</span>
                    </div>
                  ),
                },
                {
                  key: 'department',
                  header: t("ဌာန (အမြဲတမ်း)"),
                  render: (row) =>
                    row.department ? (
                      <span>
                        {row.department.code} — {row.department.name}
                      </span>
                    ) : (
                      departmentLabel(row.department, null)
                    ),
                },
                {
                  key: 'status',
                  header: COPY.status,
                  render: (row) => <StatusBadge status={row.is_active} />,
                },
                {
                  key: 'staffing',
                  header: t("ဝန်ထမ်း အင်အား"),
                  render: (row) => {
                    if (!staffing) {
                      return COPY.unknown;
                    }
                    const counts = staffing[row.id] ?? { staff: 0, officers: 0 };
                    return (
                      <div className="cell-stack">
                        <span>{counts.staff} {t("အသက်ဝင် ဝန်ထမ်း")}</span>
                        <span className="cell-muted">{counts.officers} {t("တာဝန်ခံ အရာရှိ")}</span>
                      </div>
                    );
                  },
                },
                {
                  key: 'actions',
                  header: COPY.actions,
                  align: 'right',
                  render: (row) => (
                    <div className="record-actions record-actions-right">
                      <button
                        type="button"
                        className="button button-view button-small"
                        onClick={() => setDetail(row)}
                        disabled={busy}
                      >
                        <Icon name="eye" size={15} />
                        {COPY.view}
                      </button>
                      <button
                        type="button"
                        className="button button-edit button-small"
                        onClick={() => openEdit(row)}
                        disabled={busy}
                      >
                        <Icon name="edit" size={15} />
                        {COPY.update}
                      </button>
                      <button
                        type="button"
                        className={`button button-small ${row.is_active ? 'button-deactivate' : 'button-activate'}`}
                        onClick={() =>
                          openStatus(row, row.is_active ? 'deactivate' : 'activate')
                        }
                        disabled={busy}
                      >
                        <Icon name={row.is_active ? 'deactivate' : 'activate'} size={15} />
                        {row.is_active ? t("အသက်မဝင်စေရန်") : t("အသက်ဝင်စေရန်")}
                      </button>
                    </div>
                  ),
                },
              ]}
              emptyTitle={t("ဌာနခွဲ မတွေ့ပါ")}
              emptyDescription={t("ဌာနခွဲ အသစ်ဖန်တီးပါ သို့မဟုတ် ဌာန စစ်ထုတ်မှု ပြောင်းပါ။")}
            />
          </PageSection>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t("ဌာနခွဲ ဖန်တီးရန်")}
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setCreateOpen(false)}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}</button>
            <button
              type="button"
              className="button button-primary"
              onClick={submitCreate}
              disabled={
                busy ||
                (!isAssistantSecretary && !createForm.departmentId) ||
                (isAssistantSecretary && !managedDepartment) ||
                !createForm.name.trim() ||
                !createForm.code.trim()
              }
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t("အသက်မဝင်သော ဌာနခွဲ ဖန်တီးရန်")}</button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        {validationError ? (
          <Alert variant="error" title={COPY.actionFailedTitle}>{validationError}</Alert>
        ) : null}
        <div className="form-grid">
          {isAssistantSecretary ? (
            <Field
              label={t("ဌာန (အမြဲတမ်း)")}
              htmlFor="create-section-department-readonly"
              hint={t("သင့်လက်ရှိဌာနမှ အလိုအလျောက် သတ်မှတ်ပါသည်။")}
            >
              <input
                id="create-section-department-readonly"
                readOnly
                value={departmentLabel(managedDepartment, null)}
              />
            </Field>
          ) : (
            <DepartmentPicker
              id="create-section-department"
              label={t("ဌာန (အမြဲတမ်း)")}
              value={createForm.departmentId}
              onChange={(value) =>
                setCreateForm((current) => ({ ...current, departmentId: value }))
              }
              departments={departments}
              required
            />
          )}
          <Field label={t("အမည်")} htmlFor="create-section-name" required>
            <input
              id="create-section-name"
              value={createForm.name}
              maxLength={150}
              onChange={(event) =>
                setCreateForm((current) => ({ ...current, name: event.target.value }))
              }
            />
          </Field>
          <Field label={t("ကုဒ်")} htmlFor="create-section-code" required hint={t("ဌာနအတွင်း ထူးခြားရမည်။")}>
            <input
              id="create-section-code"
              value={createForm.code}
              maxLength={50}
              onChange={(event) =>
                setCreateForm((current) => ({ ...current, code: event.target.value }))
              }
            />
          </Field>
          <Field label={t("ဖော်ပြချက်")} htmlFor="create-section-description">
            <textarea
              id="create-section-description"
              value={createForm.description}
              onChange={(event) =>
                setCreateForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
          </Field>
        </div>
        <Alert variant="info" title={t("အသက်ဝင်စေသည့်အခါ ဝန်ထမ်း အင်အား စစ်ဆေးပါသည်")}>
          {t("ဌာနခွဲအသစ်များသည် အသက်မဝင်သေးပါ။ အသက်ဝင်စေရန် အနည်းဆုံး အသက်ဝင်ဝန်ထမ်း 1 ဦးနှင့် တာဝန်ခံအရာရှိ 1 ဦး အတိအကျ လိုအပ်ပါသည်။")}</Alert>
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={t("ဌာနခွဲ အမည် သို့မဟုတ် ကုဒ် ပြင်ဆင်ရန်")}
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setEditing(null)}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}</button>
            <button
              type="button"
              className="button button-primary"
              onClick={submitEdit}
              disabled={busy || !editForm.reason.trim()}
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t("ပြင်ဆင်ချက် သိမ်းဆည်းရန်")}</button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        {validationError ? (
          <Alert variant="error" title={COPY.actionFailedTitle}>{validationError}</Alert>
        ) : null}
        {editing ? (
          <div className="form-grid">
            <Alert variant="warning" title={t("ဌာနကို ပြောင်းလဲ၍ မရပါ")}>
              {departmentLabel(editing.department, null)}{' '}
              {t("သည် ဤဌာနခွဲ၏ အမြဲတမ်း ပိုင်ဆိုင်ဌာန ဖြစ်ပါသည်။")}</Alert>
            <Field label={t("အမည်")} htmlFor="edit-section-name" required>
              <input
                id="edit-section-name"
                value={editForm.name}
                maxLength={150}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, name: event.target.value }))
                }
              />
            </Field>
            <Field label={t("ကုဒ်")} htmlFor="edit-section-code" required>
              <input
                id="edit-section-code"
                value={editForm.code}
                maxLength={50}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, code: event.target.value }))
                }
              />
            </Field>
            <Field label={t("ဖော်ပြချက်")} htmlFor="edit-section-description">
              <textarea
                id="edit-section-description"
                value={editForm.description}
                onChange={(event) =>
                  setEditForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </Field>
            <Field
              label={t("ပြင်ဆင်ရန် အကြောင်းပြချက်")}
              htmlFor="edit-section-reason"
              required
              hint={t("စာရင်းစစ် မှတ်တမ်းအတွက် မဖြစ်မနေ လိုအပ်ပါသည်။")}
            >
              <textarea
                id="edit-section-reason"
                value={editForm.reason}
                maxLength={500}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, reason: event.target.value }))
                }
              />
            </Field>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(statusAction)}
        title={statusAction?.mode === 'activate' ? t("ဌာနခွဲ အသက်ဝင်စေရန်") : t("ဌာနခွဲ အသက်မဝင်စေရန်")}
        message={
          <>
            <p>
              {statusAction?.mode === 'activate'
                ? t("အသက်ဝင်စေမှုသည် ဌာနခွဲတွင် အနည်းဆုံး အသက်ဝင်ဝန်ထမ်း 1 ဦးနှင့် တာဝန်ခံအရာရှိ 1 ဦး အတိအကျ ရှိမရှိ စစ်ဆေးပါသည်။")
                : t("ဌာနခွဲကို အသက်မဝင်စေခြင်းက ၎င်း၏ တာဝန်ခွဲဝေမှု မှတ်တမ်းများကို ပိတ်မပစ်ပါ။")}
            </p>
            <Field
              label={t("အကြောင်းပြချက်")}
              htmlFor="section-status-reason"
              required
              error={validationError}
              hint={t("စာရင်းစစ် မှတ်တမ်းအတွက် မဖြစ်မနေ လိုအပ်ပါသည်။")}
            >
              <textarea
                id="section-status-reason"
                value={statusReason}
                maxLength={500}
                onChange={(event) => {
                  setStatusReason(event.target.value);
                  setValidationError(null);
                }}
              />
            </Field>
            <ErrorNotice error={actionError} />
          </>
        }
        confirmLabel={statusAction?.mode === 'activate' ? t("အသက်ဝင်စေရန်") : t("အသက်မဝင်စေရန်")}
        destructive={statusAction?.mode === 'deactivate'}
        busy={busy}
        onConfirm={submitStatus}
        onClose={() => setStatusAction(null)}
      />

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.code} — ${detail.name}` : t("ဌာနခွဲ")}
        wide
      >
        {detail ? (
          <>
            <ReadOnlyNotice />
            <DetailGrid
              rows={[
                {
                  label: t("ဌာန (အမြဲတမ်း)"),
                  value: departmentLabel(detail.department, null),
                },
                { label: t("ကုဒ်"), value: detail.code },
                { label: t("အမည်"), value: detail.name },
                { label: t("ဖော်ပြချက်"), value: detail.description ?? '—' },
                { label: COPY.status, value: <StatusBadge status={detail.is_active} /> },
                {
                  label: t("ဝန်ထမ်း အင်အား"),
                  value: detailStaffing ? (
                    <span>
                      {detailStaffing.staff} {t("အသက်ဝင် ဝန်ထမ်း ·")}{' '}
                      {detailStaffing.officers} {t("တာဝန်ခံ အရာရှိ")}
                    </span>
                  ) : (
                    COPY.unknown
                  ),
                },
                { label: t("ဖန်တီးသည့်အချိန်"), value: formatUtcDateTime(detail.created_at) },
                { label: t("ပြင်ဆင်သည့်အချိန်"), value: formatUtcDateTime(detail.updated_at) },
              ]}
            />
          </>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(departmentDetail)}
        onClose={() => setDepartmentDetail(null)}
        title={
          departmentDetail
            ? `${departmentDetail.code} — ${departmentDetail.name}`
            : t("ဌာန")
        }
        wide
      >
        {departmentDetail ? (
          <>
            <ReadOnlyNotice />
            <DetailGrid
              rows={[
                { label: t("အမည်"), value: departmentDetail.name },
                { label: t("ကုဒ်"), value: departmentDetail.code },
                {
                  label: t("ယူနစ် အမျိုးအစား"),
                  value: <BadgeText value={departmentDetail.unitType} />,
                },
                {
                  label: COPY.status,
                  value: <StatusBadge status={departmentDetail.isActive} />,
                },
                {
                  label: t("အသုံးပြုသူများ"),
                  value: departmentDetail.users.length,
                },
                {
                  label: t("ဖန်တီးသည့်အချိန်"),
                  value: formatUtcDateTime(departmentDetail.createdAt),
                },
                {
                  label: t("ပြင်ဆင်သည့်အချိန်"),
                  value: formatUtcDateTime(departmentDetail.updatedAt),
                },
              ]}
            />
            <h3 className="subheading">{t("အသုံးပြုသူ အချက်အလက်")}</h3>
            {departmentDetail.users.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t("အသုံးပြုသူအမည်")}</th>
                      <th>{t("အမည်")}</th>
                      <th>{t("အခန်းကဏ္ဍ")}</th>
                      <th>{COPY.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departmentDetail.users.map((user) => (
                      <tr key={user.id}>
                        <td>@{user.username}</td>
                        <td>{user.fullName}</td>
                        <td>
                          <Badge variant="info">
                            {roleLabels[user.roleId] ??
                              t("Role #{p0}", { p0: user.roleId })}
                          </Badge>
                        </td>
                        <td>
                          <StatusBadge status={user.isActive} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="cell-muted">{COPY.none}</div>
            )}
          </>
        ) : null}
      </Modal>
    </>
  );
}

const UNIT_TYPE_LABELS: Record<string, string> = localizeMap({
  department: 'ဌာန',
  office: 'ရုံး',
});

function BadgeText({ value }: { value: string }) {
  return <Badge variant="brand">{UNIT_TYPE_LABELS[value] ?? value}</Badge>;
}
