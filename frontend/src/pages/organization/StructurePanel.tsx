import { COPY, localizeMap, t } from '../../lib/i18n';
import { useEffect, useMemo, useState } from 'react';

import {
  DepartmentPicker,
  DetailGrid,
  ReadOnlyNotice,
  ScopeNote,
} from '../../components/organization/OrganizationBits';
import {
  Alert,
  Badge,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorNotice,
  Field,
  Icon,
  Modal,
  RowActions,
  StatusBadge,
  TableSkeleton,
  type ActionItem,
  type DataTableColumn,
} from '../../components/ui';
import { QuickSearchField } from '../../components/organization/ProgressiveFilters';
import { useAction } from '../../hooks/useAction';
import type { OrganizationDirectory } from '../../hooks/useOrganizationDirectory';
import { formatUtcDateTime, parseUtcDate } from '../../lib/date';
import { departmentLabel, requestTargetLabel, userLabel } from '../../lib/organization';
import { formatRoleLabel } from '../../lib/navigation';
import {
  assignmentRequestsApi,
  departmentsApi,
  sectionsApi,
  userSectionAssignmentsApi,
} from '../../services/organizationApi';
import { rolesApi } from '../../services/usersApi';
import type {
  AssignmentRequest,
  Department,
  DirectoryUser,
  Section,
  UnitType,
  UserSectionAssignment,
} from '../../types/organization';

interface StaffingCount {
  staff: number;
  officers: number;
}

interface ActivityAuditEntry {
  request: AssignmentRequest;
  actor: string;
  status: AssignmentRequest['status'];
  at: string;
}

interface ActivityData {
  requests: AssignmentRequest[];
  audit: ActivityAuditEntry[];
}

function buildActivity(rows: AssignmentRequest[] | null): ActivityData {
  if (!rows) {
    return { requests: [], audit: [] };
  }
  const sorted = [...rows].sort(
    (left, right) =>
      (parseUtcDate(right.updated_at)?.getTime() ?? 0) -
      (parseUtcDate(left.updated_at)?.getTime() ?? 0),
  );
  const audit = sorted
    .flatMap((request) =>
      request.status_history.map((entry) => ({
        request,
        actor: userLabel(entry.actor),
        status: entry.to_status,
        at: entry.created_at,
      })),
    )
    .sort(
      (left, right) =>
        (parseUtcDate(right.at)?.getTime() ?? 0) -
        (parseUtcDate(left.at)?.getTime() ?? 0),
    )
    .slice(0, 4);
  return { requests: sorted.slice(0, 3), audit };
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

const EMPTY_DEPARTMENT_FORM = {
  name: '',
  code: '',
  unitType: 'department' as UnitType,
};

export function StructurePanel({
  directory,
  isAssistantSecretary = false,
  departmentId = null,
  canManageSections = false,
  canManageDepartments = false,
}: {
  directory: OrganizationDirectory;
  isAssistantSecretary?: boolean;
  departmentId?: number | null;
  canManageSections?: boolean;
  canManageDepartments?: boolean;
}) {
  const { departments, sections, loading, error, reload } = directory;
  const { busy, error: actionError, run, clearError } = useAction();

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [unitTypeFilter, setUnitTypeFilter] = useState('');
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
  const [selectedSectionId, setSelectedSectionId] = useState<number | null>(null);
  const [departmentDetail, setDepartmentDetail] = useState<Department | null>(null);
  const [staffing, setStaffing] = useState<Record<number, StaffingCount> | null>(null);
  const [assignments, setAssignments] = useState<UserSectionAssignment[] | null>(
    null,
  );
  const [staffingToken, setStaffingToken] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [roleLabels, setRoleLabels] = useState<Record<number, string>>({});
  const [expandedDepartments, setExpandedDepartments] = useState<Set<number>>(
    () => new Set(),
  );
  const [activity, setActivity] = useState<AssignmentRequest[] | null>(null);
  const [activityToken, setActivityToken] = useState(0);
  const [departmentCatalog, setDepartmentCatalog] = useState<Department[] | null>(
    null,
  );
  const [departmentCreateOpen, setDepartmentCreateOpen] = useState(false);
  const [departmentForm, setDepartmentForm] = useState(EMPTY_DEPARTMENT_FORM);
  const [departmentEditing, setDepartmentEditing] = useState<Department | null>(
    null,
  );
  const [departmentEditForm, setDepartmentEditForm] = useState(
    EMPTY_DEPARTMENT_FORM,
  );
  const [departmentStatusAction, setDepartmentStatusAction] = useState<{
    department: Department;
    mode: StatusMode;
  } | null>(null);
  const [departmentValidationError, setDepartmentValidationError] = useState<
    string | null
  >(null);
  const [departmentStatusReason, setDepartmentStatusReason] = useState('');

  // Administrators need inactive Departments in the tree so they can be
  // reactivated. Other Organization panels keep using the active-only
  // directory projection from the shared hook.
  useEffect(() => {
    if (!canManageDepartments) {
      setDepartmentCatalog(null);
      return undefined;
    }

    const controller = new AbortController();
    departmentsApi
      .list(controller.signal, true)
      .then((rows) => setDepartmentCatalog(rows))
      .catch(() => setDepartmentCatalog(departments));
    return () => controller.abort();
  }, [canManageDepartments, departments]);

  const structureDepartments = departmentCatalog ?? departments;
  const pickerDepartments = structureDepartments.filter(
    (department) => department.isActive,
  );
  const departmentViewSections = useMemo(
    () =>
      departmentDetail
        ? sections.filter((section) => section.department_id === departmentDetail.id)
        : [],
    [departmentDetail, sections],
  );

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
    setAssignments(null);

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
        const rows: UserSectionAssignment[] = [];
        for (const response of [first, ...remaining]) {
          for (const assignment of response.data) {
            rows.push(assignment);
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
        setAssignments(rows);
      } catch {
        if (active && !controller.signal.aborted) {
          setStaffing(null);
          setAssignments(null);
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
      const sectionUnitType = structureDepartments.find(
        (department) => department.id === section.department_id,
      )?.unitType;
      const unitMatch = !unitTypeFilter || sectionUnitType === unitTypeFilter;
      const searchMatch =
        !needle ||
        section.name.toLowerCase().includes(needle) ||
        section.code.toLowerCase().includes(needle) ||
        (section.department?.name ?? '').toLowerCase().includes(needle);
      return departmentMatch && unitMatch && searchMatch;
    });
  }, [sections, structureDepartments, search, departmentFilter, unitTypeFilter]);

  const unitTypeOptions = useMemo(
    () =>
      Array.from(
        new Set(structureDepartments.map((department) => department.unitType)),
      ),
    [structureDepartments],
  );
  const selectedDepartment = structureDepartments.find(
    (department) => String(department.id) === departmentFilter,
  );
  const selectedSection =
    sections.find((section) => section.id === selectedSectionId) ?? null;

  const managedDepartment: Department | null = isAssistantSecretary
    ? structureDepartments[0] ??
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

  const managedDepartmentId = managedDepartment?.id ?? null;

  useEffect(() => {
    if (loading || structureDepartments.length === 0) {
      return;
    }
    if (
      departmentFilter &&
      structureDepartments.some(
        (department) => String(department.id) === departmentFilter,
      )
    ) {
      return;
    }
    const initialId =
      managedDepartmentId ??
      structureDepartments.find((department) =>
        sections.some((section) => section.department_id === department.id),
      )?.id ??
      structureDepartments[0].id;
    setDepartmentFilter(String(initialId));
    setExpandedDepartments((current) =>
      current.has(initialId) ? current : new Set(current).add(initialId),
    );
  }, [
    loading,
    structureDepartments,
    sections,
    departmentFilter,
    managedDepartmentId,
  ]);

  useEffect(() => {
    const selectedId = Number(departmentFilter);
    if (!departmentFilter || !Number.isFinite(selectedId)) {
      setActivity(null);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    setActivity(null);

    assignmentRequestsApi
      .list(
        { department_id: selectedId, page: 1, limit: 20 },
        controller.signal,
      )
      .then((response) => {
        if (active) {
          setActivity(response.data);
        }
      })
      .catch(() => {
        if (active) {
          setActivity([]);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [departmentFilter, activityToken]);

  const needle = search.trim().toLowerCase();

  const treeDepartments = useMemo(
    () =>
      structureDepartments.filter((department) => {
        if (unitTypeFilter && department.unitType !== unitTypeFilter) {
          return false;
        }
        if (!needle) {
          return true;
        }
        return (
          department.name.toLowerCase().includes(needle) ||
          department.code.toLowerCase().includes(needle) ||
          sections.some(
            (section) =>
              section.department_id === department.id &&
              (section.name.toLowerCase().includes(needle) ||
                section.code.toLowerCase().includes(needle)),
          )
        );
      }),
    [structureDepartments, sections, unitTypeFilter, needle],
  );

  const treeSections = useMemo(() => {
    const grouped = new Map<number, Section[]>();
    for (const section of sections) {
      const rows = grouped.get(section.department_id) ?? [];
      rows.push(section);
      grouped.set(section.department_id, rows);
    }
    return grouped;
  }, [sections]);

  // Search reveals matching branches once, but a manual chevron click can still
  // collapse them without being immediately undone on every render.
  useEffect(() => {
    if (!needle || treeDepartments.length === 0) {
      return;
    }
    setExpandedDepartments((current) => {
      const next = new Set(current);
      let changed = false;
      for (const department of treeDepartments) {
        if (!next.has(department.id)) {
          next.add(department.id);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [needle, treeDepartments]);

  const recentActivity = useMemo(() => buildActivity(activity), [activity]);

  const sectionActivity = useMemo(() => {
    if (!selectedSection || !activity) {
      return buildActivity(null);
    }
    return buildActivity(
      activity.filter(
        (request) =>
          request.target_section_id === selectedSection.id ||
          request.source_section_id === selectedSection.id,
      ),
    );
  }, [activity, selectedSection]);

  const sectionPeople = useMemo(() => {
    if (!selectedSection || !assignments) {
      return null;
    }
    const rows = assignments.filter(
      (assignment) =>
        assignment.section_id === selectedSection.id && assignment.is_active,
    );
    return {
      officers: rows
        .filter((assignment) => assignment.is_responsible_officer)
        .map(
          (assignment) =>
            `${userLabel(assignment.user)} · ${formatRoleLabel(
              assignment.user?.roleCode,
            )}`,
        ),
      staff: rows
        .filter((assignment) => assignment.user?.roleCode === 'staff')
        .map(
          (assignment) =>
            `${userLabel(assignment.user)} · ${formatRoleLabel(
              assignment.user?.roleCode,
            )}`,
        ),
    };
  }, [assignments, selectedSection]);

  function openCreate(): void {
    setCreateForm({
      ...EMPTY_CREATE,
      departmentId: isAssistantSecretary
        ? managedDepartment
          ? String(managedDepartment.id)
          : ''
        : (selectedDepartment ?? pickerDepartments[0])
          ? String((selectedDepartment ?? pickerDepartments[0]).id)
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
      setActivityToken((token) => token + 1);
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
      setActivityToken((token) => token + 1);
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
      setActivityToken((token) => token + 1);
    }
  }

  function upsertDepartment(next: Department): void {
    setDepartmentCatalog((current) => {
      const rows = current ?? departments;
      const index = rows.findIndex((department) => department.id === next.id);
      if (index === -1) {
        return [...rows, next].sort((left, right) => left.id - right.id);
      }
      const updated = [...rows];
      updated[index] = next;
      return updated;
    });
  }

  function openDepartmentCreate(): void {
    setDepartmentForm(EMPTY_DEPARTMENT_FORM);
    setDepartmentValidationError(null);
    clearError();
    setDepartmentCreateOpen(true);
  }

  function openDepartmentEdit(department: Department): void {
    setDepartmentEditing(department);
    setDepartmentEditForm({
      name: department.name,
      code: department.code,
      unitType: department.unitType,
    });
    setDepartmentValidationError(null);
    clearError();
  }

  function openDepartmentStatus(
    department: Department,
    mode: StatusMode,
  ): void {
    setDepartmentStatusAction({ department, mode });
    setDepartmentStatusReason('');
    setDepartmentValidationError(null);
    clearError();
  }

  async function submitDepartmentCreate(): Promise<void> {
    const name = departmentForm.name.trim();
    const code = departmentForm.code.trim();
    if (!name || !code) {
      setDepartmentValidationError(
        t("ဌာန အမည်နှင့် ကုဒ် ဖြည့်သွင်းပါ။"),
      );
      return;
    }
    setDepartmentValidationError(null);
    const result = await run(
      () => departmentsApi.create({ name, code, unitType: departmentForm.unitType }),
      {
        title: t("ဌာနအသစ် ဖန်တီးပြီး"),
        message: t("ဌာနအသစ်များသည် အသက်ဝင်ပြီး ဖန်တီးပါသည်။"),
      },
    );
    if (result) {
      upsertDepartment(result);
      setDepartmentCreateOpen(false);
      selectDepartment(result.id);
      reload();
      setActivityToken((token) => token + 1);
    }
  }

  async function submitDepartmentEdit(): Promise<void> {
    if (!departmentEditing) {
      return;
    }
    const name = departmentEditForm.name.trim();
    const code = departmentEditForm.code.trim();
    if (!name || !code) {
      setDepartmentValidationError(
        t("ဌာနအမည်နှင့် ကုဒ်ကို ဖြည့်သွင်းပါ။"),
      );
      return;
    }
    setDepartmentValidationError(null);
    const result = await run(
      () =>
        departmentsApi.update(departmentEditing.id, {
          name,
          code,
          unitType: departmentEditForm.unitType,
        }),
      {
        title: t("ဌာန ပြင်ဆင်ပြီး"),
        message: t("ဌာနခွဲများကို မပြောင်းလဲပါ။"),
      },
    );
    if (result) {
      upsertDepartment(result);
      setDepartmentDetail((current) =>
        current?.id === result.id ? result : current,
      );
      setDepartmentEditing(null);
      reload();
      setActivityToken((token) => token + 1);
    }
  }

  async function submitDepartmentStatus(): Promise<void> {
    if (!departmentStatusAction) {
      return;
    }
    const { department, mode } = departmentStatusAction;
    const reason = departmentStatusReason.trim();
    if (!reason) {
      setDepartmentValidationError(
        t("အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။"),
      );
      return;
    }
    setDepartmentValidationError(null);
    const request =
      mode === 'activate'
        ? () => departmentsApi.activate(department.id, { reason })
        : () => departmentsApi.deactivate(department.id, { reason });
    const result = await run(request, {
      title:
        mode === 'activate'
          ? t("ဌာန အသက်ဝင်ပြီး")
          : t("ဌာန အသက်မဝင်ဖြစ်ပြီး"),
    });
    if (result) {
      upsertDepartment(result);
      setDepartmentDetail((current) =>
        current?.id === result.id ? result : current,
      );
      setDepartmentStatusAction(null);
      reload();
      setActivityToken((token) => token + 1);
    }
  }

  const departmentUserColumns: DataTableColumn<DirectoryUser>[] = [
    {
      key: 'username',
      header: t("အသုံးပြုသူအမည်"),
      dataLabel: t("အသုံးပြုသူအမည်"),
      width: '25%',
      title: (user) => `@${user.username}`,
      render: (user) => <span className="cell-clamp">@{user.username}</span>,
    },
    {
      key: 'name',
      header: t("အမည်"),
      dataLabel: t("အမည်"),
      width: '30%',
      title: (user) => user.fullName,
      render: (user) => <span className="cell-clamp">{user.fullName}</span>,
    },
    {
      key: 'role',
      header: t("အခန်းကဏ္ဍ"),
      dataLabel: t("အခန်းကဏ္ဍ"),
      width: '30%',
      render: (user) => (
        <Badge variant="info">
          {roleLabels[user.roleId] ?? t("Role #{p0}", { p0: user.roleId })}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: COPY.status,
      dataLabel: COPY.status,
      width: '15%',
      render: (user) => <StatusBadge status={user.isActive} />,
    },
  ];

  const detailStaffing =
    detail && staffing
      ? staffing[detail.id] ?? { staff: 0, officers: 0 }
      : null;

  const activeDepartment =
    selectedDepartment ?? managedDepartment ?? structureDepartments[0] ?? null;

  function setDepartmentExpanded(departmentId: number, expanded: boolean): void {
    setExpandedDepartments((current) => {
      const next = new Set(current);
      if (expanded) {
        next.add(departmentId);
      } else {
        next.delete(departmentId);
      }
      return next;
    });
  }

  function toggleDepartment(departmentId: number): void {
    setExpandedDepartments((current) => {
      const next = new Set(current);
      if (next.has(departmentId)) {
        next.delete(departmentId);
      } else {
        next.add(departmentId);
      }
      return next;
    });
  }

  function selectDepartment(departmentId: number): void {
    setDepartmentFilter(String(departmentId));
    setSelectedSectionId(null);
    setDepartmentExpanded(departmentId, true);
  }

  function selectSection(section: Section): void {
    setDepartmentFilter(String(section.department_id));
    setSelectedSectionId(section.id);
    setDepartmentExpanded(section.department_id, true);
  }

  function backToDepartment(section: Section): void {
    setSearch('');
    setUnitTypeFilter('');
    selectDepartment(section.department_id);
  }

  function renderActivityCards(activityData: ActivityData) {
    if (!activityData.requests.length && !activityData.audit.length) {
      return null;
    }
    return (
      <div className="org-activity-grid">
        {activityData.requests.length ? (
          <section className="org-activity-card">
            <h3>{t("လတ်တလော တာဝန်ခွဲဝေမှု လှုပ်ရှားမှု")}</h3>
            <ul className="org-activity-list">
              {activityData.requests.map((request) => (
                <li key={request.id}>
                  <div className="org-activity-row">
                    <span className="org-activity-primary">
                      {t("တောင်းဆိုချက် #{p0}", { p0: request.id })} ·{' '}
                      {requestTargetLabel(request)}
                    </span>
                    <StatusBadge status={request.status} />
                  </div>
                  <span className="org-activity-meta">
                    {userLabel(request.requester)} ·{' '}
                    {formatUtcDateTime(request.updated_at)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {activityData.audit.length ? (
          <section className="org-activity-card">
            <h3>{t("စာရင်းစစ် မှတ်တမ်း")}</h3>
            <ul className="org-activity-list">
              {activityData.audit.map((entry, index) => (
                <li key={`${entry.request.id}-${entry.at}-${index}`}>
                  <div className="org-activity-row">
                    <span className="org-activity-primary">
                      {t("အခြေအနေ ပြောင်းလဲချက်")}
                    </span>
                    <StatusBadge status={entry.status} />
                  </div>
                  <span className="org-activity-meta">
                    {entry.actor} · {formatUtcDateTime(entry.at)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    );
  }

  function renderSectionDetail(section: Section) {
    const parentDepartment =
      structureDepartments.find(
        (department) => department.id === section.department_id,
      ) ?? null;
    const parentLabel = parentDepartment
      ? `${parentDepartment.code} — ${parentDepartment.name}`
      : departmentLabel(section.department, section.department_id);
    const counts = staffing ? staffing[section.id] ?? { staff: 0, officers: 0 } : null;
    const peopleValue = (names: string[]) =>
      !assignments ? (
        COPY.unknown
      ) : names.length ? (
        <span className="org-section-people">
          {names.map((name) => (
            <Badge key={name} variant="info">
              {name}
            </Badge>
          ))}
        </span>
      ) : (
        COPY.none
      );

    return (
      <>
        <div className="org-detail-header">
          <div className="org-detail-title">
            <button
              type="button"
              className="org-detail-back"
              onClick={() => backToDepartment(section)}
            >
              <Icon name="chevron" size={14} />
              {t("ဌာန အကျဉ်းချုပ်သို့ ပြန်သွားရန်")}
            </button>
            <span className="org-detail-eyebrow">
              {t("ဌာနခွဲ")} · {section.code}
            </span>
            <h2>{section.name}</h2>
            <span className="org-detail-parent">{parentLabel}</span>
            <div className="org-detail-badges">
              <StatusBadge status={section.is_active} />
              {parentDepartment ? (
                <BadgeText value={parentDepartment.unitType} />
              ) : null}
            </div>
          </div>
          <div className="org-detail-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                selectSection(section);
                setDetail(section);
              }}
              disabled={busy}
            >
              <Icon name="eye" size={15} />
              {COPY.view}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => openEdit(section)}
              disabled={busy}
            >
              <Icon name="edit" size={15} />
              {COPY.update}
            </button>
            <button
              type="button"
              className={`button ${
                section.is_active ? 'button-ghost' : 'button-primary'
              }`}
              onClick={() =>
                openStatus(section, section.is_active ? 'deactivate' : 'activate')
              }
              disabled={busy}
            >
              <Icon
                name={section.is_active ? 'deactivate' : 'activate'}
                size={15}
              />
              {section.is_active
                ? t("အသက်မဝင်စေရန်")
                : t("အသက်ဝင်စေရန်")}
            </button>
          </div>
        </div>

        <ScopeNote variant="workspace">
          {isAssistantSecretary
            ? t("သင့်ဌာနအတွင်းရှိ ဌာနခွဲများကိုသာ ဖန်တီး၊ ပြင်ဆင်နှင့် အသက်ဝင်/အသက်မဝင် ပြုလုပ်နိုင်ပါသည်။ ဌာနပြောင်းလဲမှုကို ဆာဗာမှ ပိတ်ဆို့ထားပါသည်။")
            : t("ဌာနခွဲတစ်ခု၏ ဌာနသည် အမြဲတမ်း ဖြစ်ပါသည်။ ဖန်တီးခြင်း၊ ပြင်ဆင်ခြင်းနှင့် အခြေအနေ ပြောင်းလဲခြင်းတို့ကို စီမံအုပ်ချုပ်သူများသာ ဆောင်ရွက်နိုင်ပါသည်။ အကြောင်းပြချက်အားလုံးကို ဆာဗာမှ စာရင်းစစ် မှတ်တမ်းတွင် မှတ်သားပါသည်။")}
        </ScopeNote>

        <div className="org-detail-card">
          <div className="org-detail-card-head">
            <div>
              <h3>{t("ဌာနခွဲ အသေးစိတ်")}</h3>
              <p>{t("အမြဲတမ်း ဌာန၊ အခြေအနေနှင့် လက်ရှိ ဝန်ထမ်း အခြေအနေ မြင်ကွင်း။")}</p>
            </div>
          </div>
          <DetailGrid
            rows={[
              { label: t("ဌာန (အမြဲတမ်း)"), value: parentLabel },
              { label: t("ကုဒ်"), value: section.code },
              { label: t("အမည်"), value: section.name },
              { label: t("ဖော်ပြချက်"), value: section.description ?? '—' },
              { label: COPY.status, value: <StatusBadge status={section.is_active} /> },
              {
                label: t("ဝန်ထမ်း အင်အား"),
                value: counts ? (
                  <span>
                    {counts.staff} {t("အသက်ဝင် ဝန်ထမ်း ·")}{' '}
                    {counts.officers} {t("တာဝန်ခံ အရာရှိ")}
                  </span>
                ) : (
                  COPY.unknown
                ),
              },
              {
                label: t("တာဝန်ခံ အရာရှိ"),
                value: peopleValue(sectionPeople?.officers ?? []),
              },
              {
                label: t("ဝန်ထမ်းများ"),
                value: peopleValue(sectionPeople?.staff ?? []),
              },
              {
                label: t("ဖန်တီးသည့်အချိန်"),
                value: formatUtcDateTime(section.created_at),
              },
              {
                label: t("ပြင်ဆင်သည့်အချိန်"),
                value: formatUtcDateTime(section.updated_at),
              },
            ]}
          />
        </div>

        {renderActivityCards(sectionActivity)}
      </>
    );
  }

  return (
    <div className="org-workspace org-workspace-structure org-workspace-split">
      <ErrorNotice error={error} onRetry={reload} variant="workspace" />

      <div className="org-split-shell">
        <aside
          className="org-split-master"
          aria-label={t("ဌာနနှင့် ဌာနခွဲ သစ်ပင်")}
        >
          <div className="org-split-card">
            <div className="org-split-card-head">
              <div>
                <h2>{t("ဌာနများ")}</h2>
                <p>{t("ဌာနနှင့် ဌာနခွဲများကို ရှာဖွေပြီး ရွေးချယ်ပါ။")}</p>
              </div>
              <div className="org-split-head-actions">
                {canManageDepartments ? (
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={openDepartmentCreate}
                    disabled={busy}
                  >
                    <Icon name="plus" size={14} />
                    {t("ဌာန အသစ် ထည့်ရန်")}
                  </button>
                ) : null}
                <span className="org-split-count">{treeDepartments.length}</span>
              </div>
            </div>

            <div className="org-split-toolbar">
              <div className="filter-search-slot">
                <QuickSearchField
                  id="structure-search"
                  value={search}
                  onChange={(value) => setSearch(value)}
                  hint={t("အမည် သို့မဟုတ် ကုဒ်")}
                  placeholder={t("ဌာန သို့မဟုတ် ဌာနခွဲ ရှာဖွေရန်")}
                />
              </div>
              <div className="filter-quick-slot">
                <Field
                  label={t("ယူနစ် အမျိုးအစား")}
                  htmlFor="structure-unit-type"
                >
                  <select
                    id="structure-unit-type"
                    value={unitTypeFilter}
                    onChange={(event) => setUnitTypeFilter(event.target.value)}
                  >
                    <option value="">{t("အားလုံး")}</option>
                    {unitTypeOptions.map((unitType) => (
                      <option value={unitType} key={unitType}>
                        {UNIT_TYPE_LABELS[unitType] ?? unitType}
                      </option>
                    ))}
                  </select>
                </Field>
                <button
                  type="button"
                  className="button button-ghost button-icon"
                  onClick={reload}
                  disabled={loading}
                  aria-label={t("လမ်းညွှန်ချက် ပြန်လည်တင်ရန်")}
                  title={t("လမ်းညွှန်ချက် ပြန်လည်တင်ရန်")}
                >
                  <Icon name="refresh" size={15} />
                </button>
              </div>
            </div>

            <div
              className="org-tree"
              role="tree"
              aria-label={t("ဌာနနှင့် ဌာနခွဲ သစ်ပင်")}
            >
              {loading ? (
                <TableSkeleton rows={5} columns={2} variant="workspace" />
              ) : treeDepartments.length === 0 ? (
                <EmptyState
                  variant="workspace"
                  title={t("ဌာန မတွေ့ပါ")}
                  description={t("လက်ရှိ စစ်ထုတ်မှုနှင့် ကိုက်ညီသော ဌာန မရှိပါ။")}
                />
              ) : (
                treeDepartments.map((department) => {
                  const departmentSections =
                    treeSections.get(department.id) ?? [];
                  const visibleSections = !needle
                    ? departmentSections
                    : departmentSections.filter(
                        (section) =>
                          section.name.toLowerCase().includes(needle) ||
                          section.code.toLowerCase().includes(needle),
                      );
                  const expanded = expandedDepartments.has(department.id);
                  const selected = activeDepartment?.id === department.id;
                  const sectionPanelId = `org-tree-sections-${department.id}`;

                  return (
                    <div
                      className="org-tree-group"
                      key={department.id}
                      role="group"
                    >
                      <div
                        className={`org-tree-dept${selected ? ' is-selected' : ''}`}
                      >
                        <button
                          type="button"
                          className="org-tree-toggle"
                          aria-expanded={expanded}
                          aria-controls={sectionPanelId}
                          aria-label={`${expanded ? t("ဌာနခွဲများ ခေါက်ရန်") : t("ဌာနခွဲများ ချဲ့ရန်")}: ${department.name}`}
                          onClick={() => toggleDepartment(department.id)}
                          onKeyDown={(event) => {
                            if (
                              event.key === 'ArrowRight' ||
                              event.key === 'ArrowLeft'
                            ) {
                              event.preventDefault();
                              setDepartmentExpanded(
                                department.id,
                                event.key === 'ArrowRight',
                              );
                            }
                          }}
                        >
                          <span className="org-tree-caret" aria-hidden="true">
                            <Icon name="chevron" size={13} />
                          </span>
                        </button>
                        <button
                          type="button"
                          className="org-tree-dept-main"
                          role="treeitem"
                          aria-selected={selected}
                          onClick={() => selectDepartment(department.id)}
                        >
                          <span
                            className={`org-tree-dot${department.isActive ? ' is-active' : ''}`}
                            aria-hidden="true"
                          />
                          <span className="org-tree-node-label">
                            <strong>{department.name}</strong>
                            <span>
                              {department.code} · {departmentSections.length}{' '}
                              {t("ဌာနခွဲများ")}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="org-tree-view"
                          onClick={() => setDepartmentDetail(department)}
                          aria-label={COPY.view}
                          title={COPY.view}
                        >
                          <Icon name="eye" size={14} />
                        </button>
                      </div>
                      <div
                        className="org-tree-sections"
                        id={sectionPanelId}
                        role="group"
                        hidden={!expanded || visibleSections.length === 0}
                      >
                        {visibleSections.map((section) => {
                          const sectionSelected = selectedSectionId === section.id;
                          return (
                            <button
                              type="button"
                              className={`org-tree-section${
                                sectionSelected || detail?.id === section.id
                                  ? ' is-current'
                                  : ''
                              }`}
                              key={section.id}
                              role="treeitem"
                              aria-selected={sectionSelected}
                              aria-current={sectionSelected ? 'true' : undefined}
                              onClick={() => selectSection(section)}
                            >
                              <span
                                className={`org-tree-dot${section.is_active ? ' is-active' : ''}`}
                                aria-hidden="true"
                              />
                              <span className="org-tree-node-label">
                                <strong>{section.name}</strong>
                                <span>{section.code}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        <section
          className="org-split-detail"
          aria-label={
            selectedSection ? t("ဌာနခွဲ အသေးစိတ်") : t("ဌာန အသေးစိတ်")
          }
        >
          {loading ? (
            <TableSkeleton rows={6} columns={4} variant="workspace" />
          ) : selectedSection ? (
            renderSectionDetail(selectedSection)
          ) : !activeDepartment ? (
            <EmptyState
              variant="workspace"
              title={t("ဌာန အချက်အလက် မရနိုင်ပါ")}
              description={departmentLabel(null, null)}
            />
          ) : (
            <>
              <div className="org-detail-header">
                <div className="org-detail-title">
                  <span className="org-detail-eyebrow">
                    {t("ဌာန")} · {activeDepartment.code}
                  </span>
                  <h2>{activeDepartment.name}</h2>
                  <div className="org-detail-badges">
                    <StatusBadge status={activeDepartment.isActive} />
                    <BadgeText value={activeDepartment.unitType} />
                  </div>
                </div>
                <div className="org-detail-actions">
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setDepartmentDetail(activeDepartment)}
                  >
                    <Icon name="eye" size={15} />
                    {COPY.view}
                  </button>
                  {canManageDepartments ? (
                    <>
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => openDepartmentEdit(activeDepartment)}
                        disabled={busy}
                      >
                        <Icon name="edit" size={15} />
                        {t("ဌာန ပြင်ဆင်ရန်")}
                      </button>
                      <button
                        type="button"
                        className={`button ${
                          activeDepartment.isActive
                            ? 'button-ghost'
                            : 'button-primary'
                        }`}
                        onClick={() =>
                          openDepartmentStatus(
                            activeDepartment,
                            activeDepartment.isActive ? 'deactivate' : 'activate',
                          )
                        }
                        disabled={busy}
                      >
                        <Icon
                          name={
                            activeDepartment.isActive ? 'deactivate' : 'activate'
                          }
                          size={15}
                        />
                        {activeDepartment.isActive
                          ? t("ဌာန အသက်မဝင်စေရန်")
                          : t("ဌာန အသက်ဝင်စေရန်")}
                      </button>
                    </>
                  ) : null}
                  {canManageSections ? (
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={openCreate}
                      disabled={busy}
                    >
                      <Icon name="plus" size={15} />
                      {t("ဌာနခွဲ အသစ်")}
                    </button>
                  ) : null}
                </div>
              </div>

              <ScopeNote variant="workspace">
                {isAssistantSecretary
                  ? t("သင့်ဌာနအတွင်းရှိ ဌာနခွဲများကိုသာ ဖန်တီး၊ ပြင်ဆင်နှင့် အသက်ဝင်/အသက်မဝင် ပြုလုပ်နိုင်ပါသည်။ ဌာနပြောင်းလဲမှုကို ဆာဗာမှ ပိတ်ဆို့ထားပါသည်။")
                  : t("ဌာနခွဲတစ်ခု၏ ဌာနသည် အမြဲတမ်း ဖြစ်ပါသည်။ ဖန်တီးခြင်း၊ ပြင်ဆင်ခြင်းနှင့် အခြေအနေ ပြောင်းလဲခြင်းတို့ကို စီမံအုပ်ချုပ်သူများသာ ဆောင်ရွက်နိုင်ပါသည်။ အကြောင်းပြချက်အားလုံးကို ဆာဗာမှ စာရင်းစစ် မှတ်တမ်းတွင် မှတ်သားပါသည်။")}
              </ScopeNote>

              <div className="org-detail-card">
                <div className="org-detail-card-head">
                  <div>
                    <h3>{t("ဌာနခွဲများ")}</h3>
                    <p>
                      {t("အမြဲတမ်း ဌာန၊ အခြေအနေနှင့် လက်ရှိ ဝန်ထမ်း အခြေအနေ မြင်ကွင်း။")}
                    </p>
                  </div>
                  <span className="org-detail-count">
                    {filteredSections.length}
                  </span>
                </div>
                <DataTable
                  variant="workspace"
                  rowKey={(row) => row.id}
                  data={filteredSections}
                  columns={[
                    {
                      key: 'section',
                      header: t("ဌာနခွဲ"),
                      dataLabel: t("ဌာနခွဲ"),
                      width: '30%',
                      title: (row) => `${row.name} · ${row.code}`,
                      render: (row) => (
                        <div className="cell-stack">
                          <strong>{row.name}</strong>
                          <span className="cell-muted">{row.code}</span>
                        </div>
                      ),
                    },
                    {
                      key: 'status',
                      header: COPY.status,
                      dataLabel: COPY.status,
                      width: '14%',
                      render: (row) => <StatusBadge status={row.is_active} />,
                    },
                    {
                      key: 'staffing',
                      header: t("ဝန်ထမ်း အင်အား"),
                      dataLabel: t("ဝန်ထမ်း အင်အား"),
                      width: '24%',
                      render: (row) => {
                        if (!staffing) {
                          return COPY.unknown;
                        }
                        const counts = staffing[row.id] ?? {
                          staff: 0,
                          officers: 0,
                        };
                        return (
                          <div className="cell-stack">
                            <span>
                              {counts.staff} {t("အသက်ဝင် ဝန်ထမ်း")}
                            </span>
                            <span className="cell-muted">
                              {counts.officers} {t("တာဝန်ခံ အရာရှိ")}
                            </span>
                          </div>
                        );
                      },
                    },
                    {
                      key: 'actions',
                      header: COPY.actions,
                      dataLabel: '',
                      align: 'right',
                      width: '32%',
                      render: (row) => {
                        const actions: ActionItem[] = [
                          {
                            label: COPY.view,
                            icon: 'eye',
                            tone: 'view',
                            onClick: () => setDetail(row),
                            disabled: busy,
                          },
                          {
                            label: COPY.update,
                            icon: 'edit',
                            tone: 'primary',
                            onClick: () => openEdit(row),
                            disabled: busy,
                          },
                          {
                            label: row.is_active
                              ? t("အသက်မဝင်စေရန်")
                              : t("အသက်ဝင်စေရန်"),
                            icon: row.is_active ? 'deactivate' : 'activate',
                            tone: row.is_active ? 'warning' : 'success',
                            onClick: () =>
                              openStatus(
                                row,
                                row.is_active ? 'deactivate' : 'activate',
                              ),
                            disabled: busy,
                          },
                        ];
                        return <RowActions items={actions} visibleCount={2} />;
                      },
                    },
                  ]}
                  emptyTitle={t("ဌာနခွဲ မတွေ့ပါ")}
                  emptyDescription={t("ဌာနခွဲ အသစ်ဖန်တီးပါ သို့မဟုတ် ဌာန စစ်ထုတ်မှု ပြောင်းပါ။")}
                />
              </div>

              {renderActivityCards(recentActivity)}
            </>
          )}
        </section>
      </div>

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
              departments={pickerDepartments}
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
            <h3 className="subheading">{t("ဌာနခွဲများ")}</h3>
            {departmentViewSections.length ? (
              <ul className="org-view-sections">
                {departmentViewSections.map((section) => (
                  <li key={section.id}>
                    <strong>{section.name}</strong>
                    <code>{section.code}</code>
                    <StatusBadge status={section.is_active} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="cell-muted">{COPY.none}</div>
            )}
            <h3 className="subheading">{t("အသုံးပြုသူ အချက်အလက်")}</h3>
            {departmentDetail.users.length ? (
              <DataTable
                variant="workspace"
                rowKey={(user) => user.id}
                data={departmentDetail.users}
                columns={departmentUserColumns}
              />
            ) : (
              <div className="cell-muted">{COPY.none}</div>
            )}
          </>
        ) : null}
      </Modal>

      <Modal
        open={departmentCreateOpen}
        onClose={() => setDepartmentCreateOpen(false)}
        title={t("ဌာနအသစ် ဖန်တီးရန်")}
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setDepartmentCreateOpen(false)}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={submitDepartmentCreate}
              disabled={
                busy ||
                !departmentForm.name.trim() ||
                !departmentForm.code.trim()
              }
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t("ဌာနအသစ် ဖန်တီးရန်")}
            </button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        {departmentValidationError ? (
          <Alert variant="error" title={COPY.actionFailedTitle}>
            {departmentValidationError}
          </Alert>
        ) : null}
        <div className="form-grid">
          <Field label={t("အမည်")} htmlFor="create-department-name" required>
            <input
              id="create-department-name"
              value={departmentForm.name}
              maxLength={100}
              onChange={(event) =>
                setDepartmentForm((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
            />
          </Field>
          <Field
            label={t("ကုဒ်")}
            htmlFor="create-department-code"
            required
            hint={t("ဌာနအားလုံးတွင် ထူးခြားရမည်။")}
          >
            <input
              id="create-department-code"
              value={departmentForm.code}
              maxLength={50}
              onChange={(event) =>
                setDepartmentForm((current) => ({
                  ...current,
                  code: event.target.value,
                }))
              }
            />
          </Field>
          <Field
            label={t("ယူနစ် အမျိုးအစား")}
            htmlFor="create-department-unit-type"
          >
            <select
              id="create-department-unit-type"
              value={departmentForm.unitType}
              onChange={(event) =>
                setDepartmentForm((current) => ({
                  ...current,
                  unitType: event.target.value as UnitType,
                }))
              }
            >
              {(['department', 'office'] as UnitType[]).map((unitType) => (
                <option value={unitType} key={unitType}>
                  {UNIT_TYPE_LABELS[unitType] ?? unitType}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Alert variant="info" title={t("ဌာနအသစ် ဖန်တီးရန်")}>
          {t("ဌာနအသစ်များသည် အသက်ဝင်ပြီး ဖန်တီးပါသည်။")}
        </Alert>
      </Modal>

      <Modal
        open={Boolean(departmentEditing)}
        onClose={() => setDepartmentEditing(null)}
        title={t("ဌာန ပြင်ဆင်ရန်")}
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setDepartmentEditing(null)}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={submitDepartmentEdit}
              disabled={
                busy ||
                !departmentEditForm.name.trim() ||
                !departmentEditForm.code.trim()
              }
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t("ပြင်ဆင်ချက် သိမ်းဆည်းရန်")}
            </button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        {departmentValidationError ? (
          <Alert variant="error" title={COPY.actionFailedTitle}>
            {departmentValidationError}
          </Alert>
        ) : null}
        {departmentEditing ? (
          <div className="form-grid">
            <Alert variant="info" title={t("ဌာန ပြင်ဆင်ရန်")}>
              {t("ဌာနခွဲများကို မပြောင်းလဲပါ။")}
            </Alert>
            <Field label={t("အမည်")} htmlFor="edit-department-name" required>
              <input
                id="edit-department-name"
                value={departmentEditForm.name}
                maxLength={100}
                onChange={(event) =>
                  setDepartmentEditForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
              />
            </Field>
            <Field
              label={t("ကုဒ်")}
              htmlFor="edit-department-code"
              required
              hint={t("ဌာနအားလုံးတွင် ထူးခြားရမည်။")}
            >
              <input
                id="edit-department-code"
                value={departmentEditForm.code}
                maxLength={50}
                onChange={(event) =>
                  setDepartmentEditForm((current) => ({
                    ...current,
                    code: event.target.value,
                  }))
                }
              />
            </Field>
            <Field
              label={t("ယူနစ် အမျိုးအစား")}
              htmlFor="edit-department-unit-type"
            >
              <select
                id="edit-department-unit-type"
                value={departmentEditForm.unitType}
                onChange={(event) =>
                  setDepartmentEditForm((current) => ({
                    ...current,
                    unitType: event.target.value as UnitType,
                  }))
                }
              >
                {(['department', 'office'] as UnitType[]).map((unitType) => (
                  <option value={unitType} key={unitType}>
                    {UNIT_TYPE_LABELS[unitType] ?? unitType}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(departmentStatusAction)}
        title={
          departmentStatusAction?.mode === 'activate'
            ? t("ဌာန အသက်ဝင်စေရန်")
            : t("ဌာန အသက်မဝင်စေရန်")
        }
        message={
          <>
            <p>
              {departmentStatusAction?.mode === 'activate'
                ? t('ဌာန "{p0}" ကို အသက်ဝင်စေမည်။ ဆာဗာမှ အခြေအနေကို စစ်ဆေးပါသည်။', {
                    p0: departmentStatusAction.department.name,
                  })
                : t('ဌာန "{p0}" ကို အသက်မဝင်စေမည်။ ဌာနခွဲများနှင့် တာဝန်ခွဲဝေမှုများ မပြောင်းလဲပါ။', {
                    p0: departmentStatusAction?.department.name ?? '',
                  })}
            </p>
            <Field
              label={t("အကြောင်းပြချက်")}
              htmlFor="department-status-reason"
              required
              error={departmentValidationError}
              hint={t("စာရင်းစစ် မှတ်တမ်းအတွက် မဖြစ်မနေ လိုအပ်ပါသည်။")}
            >
              <textarea
                id="department-status-reason"
                value={departmentStatusReason}
                maxLength={500}
                onChange={(event) => {
                  setDepartmentStatusReason(event.target.value);
                  setDepartmentValidationError(null);
                }}
              />
            </Field>
            <ErrorNotice error={actionError} />
          </>
        }
        confirmLabel={
          departmentStatusAction?.mode === 'activate'
            ? t("ဌာန အသက်ဝင်စေရန်")
            : t("ဌာန အသက်မဝင်စေရန်")
        }
        destructive={departmentStatusAction?.mode === 'deactivate'}
        busy={busy}
        onConfirm={submitDepartmentStatus}
        onClose={() => setDepartmentStatusAction(null)}
      />
    </div>
  );
}

const UNIT_TYPE_LABELS: Record<string, string> = localizeMap({
  department: 'ဌာန',
  office: 'ရုံး',
});

function BadgeText({ value }: { value: string }) {
  return <Badge variant="brand">{UNIT_TYPE_LABELS[value] ?? value}</Badge>;
}
