import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';

import { PageSection, DetailGrid, ReadOnlyNotice } from '../../components/organization/OrganizationBits';
import {
  Alert,
  Badge,
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  ErrorNotice,
  Field,
  FilterBar,
  Icon,
  Modal,
  PageHeader,
  Pagination,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useAction } from '../../hooks/useAction';
import { getErrorMessage } from '../../lib/api';
import { formatUtcDateTime } from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
import { formatRoleLabel } from '../../lib/navigation';
import { departmentsApi, sectionsApi } from '../../services/organizationApi';
import { rolesApi, usersApi } from '../../services/usersApi';
import type { PaginationMeta } from '../../types/api';
import type { Department, Section } from '../../types/organization';
import type {
  CreateUserBody,
  ManagedUser,
  RoleOption,
  UpdateUserBody,
  UserLifecycleBody,
} from '../../types/users';
import { AccessDeniedPage } from '../AccessDeniedPage';

const PAGE_SIZE = 10;
const OPERATIONAL_ROLE_CODES = ['officer', 'staff'];

type StatusFilter = 'all' | 'active' | 'inactive';

type UserFormState = {
  username: string;
  password: string;
  fullName: string;
  position: string;
  email: string;
  departmentId: string;
  roleId: string;
  sectionId: string;
  isResponsibleOfficer: boolean;
  reason: string;
};

const EMPTY_FORM: UserFormState = {
  username: '',
  password: '',
  fullName: '',
  position: '',
  email: '',
  departmentId: '',
  roleId: '',
  sectionId: '',
  isResponsibleOfficer: false,
  reason: '',
};

type EditorState =
  | { mode: 'create'; user: null }
  | { mode: 'edit'; user: ManagedUser };

type LifecycleState = {
  user: ManagedUser;
  mode: 'activate' | 'deactivate';
};

function positiveId(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function optionalEmail(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function ModalFooter({
  busy,
  onCancel,
  submitLabel,
  formId,
  destructive = false,
}: {
  busy: boolean;
  onCancel: () => void;
  submitLabel: string;
  formId: string;
  destructive?: boolean;
}) {
  return (
    <>
      <button
        type="button"
        className="button button-secondary"
        onClick={onCancel}
        disabled={busy}
      >
        {COPY.cancel}
      </button>
      <button
        type="submit"
        form={formId}
        className={`button ${destructive ? 'button-danger' : 'button-primary'}`}
        disabled={busy}
      >
        {busy ? <span className="spinner" aria-hidden="true" /> : null}
        {submitLabel}
      </button>
    </>
  );
}

export function UsersPage() {
  const { session } = useAuth();
  const isAdmin = session?.user.roleCode === 'system_administrator';
  const { busy, error, run, clearError } = useAction();

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [page, setPage] = useState(1);

  const [detail, setDetail] = useState<ManagedUser | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [lifecycle, setLifecycle] = useState<LifecycleState | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState('');
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    if (!isAdmin) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    setDirectoryLoading(true);
    setDirectoryError(null);

    Promise.all([
      usersApi.list(controller.signal),
      rolesApi.list(controller.signal),
      departmentsApi.list(controller.signal),
      sectionsApi.list(undefined, controller.signal),
    ])
      .then(([userRows, roleRows, departmentRows, sectionRows]) => {
        if (!active) {
          return;
        }
        setUsers(userRows);
        setRoles(roleRows);
        setDepartments(departmentRows);
        setSections(sectionRows);
      })
      .catch((caught: unknown) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setDirectoryError(getErrorMessage(caught));
        setUsers([]);
        setRoles([]);
        setDepartments([]);
        setSections([]);
      })
      .finally(() => {
        if (active) {
          setDirectoryLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isAdmin, reloadToken]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      if (
        query &&
        ![user.username, user.fullName, user.email ?? ''].some((value) =>
          value.toLowerCase().includes(query),
        )
      ) {
        return false;
      }
      if (roleFilter && String(user.roleId) !== roleFilter) {
        return false;
      }
      if (departmentFilter && String(user.departmentId) !== departmentFilter) {
        return false;
      }
      if (statusFilter === 'active' && !user.isActive) {
        return false;
      }
      if (statusFilter === 'inactive' && user.isActive) {
        return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter, departmentFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter, statusFilter, departmentFilter]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const pagedUsers = filteredUsers.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const pagination: PaginationMeta = {
    page,
    limit: PAGE_SIZE,
    total: filteredUsers.length,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };

  const selectedRoleCode =
    roles.find((role) => String(role.id) === form.roleId)?.code ?? null;
  const isOperationalRole =
    selectedRoleCode !== null &&
    OPERATIONAL_ROLE_CODES.includes(selectedRoleCode);
  const showSectionControls = editor?.mode === 'create' && isOperationalRole;
  const availableSections = sections.filter(
    (section) =>
      section.is_active &&
      (!form.departmentId ||
        String(section.department_id) === form.departmentId),
  );

  function updateForm<K extends keyof UserFormState>(
    key: K,
    value: UserFormState[K],
  ): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openCreate(): void {
    clearError();
    setFormError(null);
    setForm(EMPTY_FORM);
    setEditor({ mode: 'create', user: null });
  }

  function openEdit(user: ManagedUser): void {
    clearError();
    setFormError(null);
    setForm({
      username: user.username,
      password: '',
      fullName: user.fullName,
      position: user.position ?? '',
      email: user.email ?? '',
      departmentId: user.departmentId ? String(user.departmentId) : '',
      roleId: user.roleId ? String(user.roleId) : '',
      sectionId: '',
      isResponsibleOfficer: false,
      reason: '',
    });
    setEditor({ mode: 'edit', user });
  }

  function openLifecycle(
    user: ManagedUser,
    mode: LifecycleState['mode'],
  ): void {
    clearError();
    setLifecycleError(null);
    setLifecycleReason('');
    setLifecycle({ user, mode });
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!editor) {
      return;
    }

    const reason = form.reason.trim();
    const username = form.username.trim();
    const fullName = form.fullName.trim();
    const roleId = positiveId(form.roleId);
    const departmentId = positiveId(form.departmentId);
    const sectionId = positiveId(form.sectionId);
    const password = form.password;
    const selectedCreateRole =
      editor.mode === 'create'
        ? roles.find((role) => role.id === roleId)?.code ?? null
        : null;
    const isOperationalCreate =
      editor.mode === 'create' &&
      selectedCreateRole !== null &&
      OPERATIONAL_ROLE_CODES.includes(selectedCreateRole);

    if (!username || !fullName || !roleId) {
      setFormError(t('လိုအပ်သော အချက်အလက်များ ဖြည့်သွင်းပါ။'));
      return;
    }
    if (!reason) {
      setFormError(t('အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။'));
      return;
    }
    if (password && password.length < 8) {
      setFormError(t('စကားဝှက်သည် အနည်းဆုံး စာလုံး ၈ လိုအပ်ပါသည်။'));
      return;
    }
    if (editor.mode === 'create' && !password) {
      setFormError(t('စကားဝှက် ထည့်ပါ။'));
      return;
    }
    if (isOperationalCreate && !departmentId) {
      setFormError(t('အရာရှိနှင့် ဝန်ထမ်းများအတွက် ဌာန ရွေးချယ်ပါ။'));
      return;
    }
    if (isOperationalCreate && form.isResponsibleOfficer && !sectionId) {
      setFormError(t('တာဝန်ခံ အရာရှိအတွက် ဌာနခွဲ ရွေးချယ်ပါ။'));
      return;
    }
    if (
      isOperationalCreate &&
      form.isResponsibleOfficer &&
      selectedCreateRole !== 'officer'
    ) {
      setFormError(t('တာဝန်ခံ အရာရှိသည် အရာရှိ အခန်းကဏ္ဍသာ ဖြစ်ရပါမည်။'));
      return;
    }

    setFormError(null);
    let result: ManagedUser | null;

    if (editor.mode === 'create') {
      const body: CreateUserBody = {
        username,
        fullName,
        position: form.position.trim(),
        roleId,
        password,
        reason,
        ...(optionalEmail(form.email) ? { email: optionalEmail(form.email) } : {}),
        ...(departmentId ? { departmentId } : {}),
        ...(isOperationalCreate && sectionId ? { sectionId } : {}),
        ...(isOperationalCreate && selectedCreateRole === 'officer'
          ? { isResponsibleOfficer: form.isResponsibleOfficer }
          : {}),
      };
      result = await run(
        () => usersApi.create(body),
        { title: t('အသုံးပြုသူ ဖန်တီးပြီး') },
      );
    } else {
      const body: UpdateUserBody = {
        username,
        fullName,
        position: form.position.trim(),
        roleId,
        reason,
        email: optionalEmail(form.email) ?? null,
        departmentId: departmentId ?? null,
        ...(password ? { password } : {}),
      };
      result = await run(
        () => usersApi.update(editor.user.id, body),
        { title: t('အသုံးပြုသူ ပြင်ဆင်ပြီး') },
      );
    }

    if (result) {
      setDetail((current) =>
        current?.id === result.id ? result : current,
      );
      setEditor(null);
      reload();
    }
  }

  async function handleLifecycleConfirm(): Promise<void> {
    if (!lifecycle) {
      return;
    }

    const reason = lifecycleReason.trim();
    if (!reason) {
      setLifecycleError(t('အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။'));
      return;
    }

    setLifecycleError(null);
    const body: UserLifecycleBody = { reason };
    const result = await run(
      () =>
        lifecycle.mode === 'activate'
          ? usersApi.activate(lifecycle.user.id, body)
          : usersApi.deactivate(lifecycle.user.id, body),
      {
        title:
          lifecycle.mode === 'activate'
            ? t('အသက်ဝင်စေပြီး')
            : t('အသက်မဝင်စေပြီး'),
      },
    );

    if (result) {
      setDetail((current) =>
        current?.id === result.id ? result : current,
      );
      setLifecycle(null);
      setLifecycleReason('');
      reload();
    }
  }

  const columns: DataTableColumn<ManagedUser>[] = [
    {
      key: 'id',
      header: 'ID',
      render: (user) => <span className="cell-pill">#{user.id}</span>,
    },
    {
      key: 'identity',
      header: t('အသုံးပြုသူအမည်'),
      render: (user) => (
        <div className="cell-stack">
          <strong>@{user.username}</strong>
          <span className="cell-muted">{user.fullName}</span>
        </div>
      ),
    },
    {
      key: 'email',
      header: t('အီးမေးလ်'),
      render: (user) => user.email ?? COPY.none,
    },
    {
      key: 'department',
      header: t('ဌာန'),
      render: (user) =>
        user.department ? (
          <div className="cell-stack">
            <span>{user.department.name}</span>
            <span className="cell-muted">{user.department.code}</span>
          </div>
        ) : (
          COPY.none
        ),
    },
    {
      key: 'role',
      header: t('အခန်းကဏ္ဍ'),
      render: (user) => (
        <Badge variant="info">{formatRoleLabel(user.role?.code)}</Badge>
      ),
    },
    {
      key: 'status',
      header: COPY.status,
      render: (user) => <StatusBadge status={user.isActive} />,
    },
    {
      key: 'createdAt',
      header: t('ရက်စွဲ'),
      render: (user) => formatUtcDateTime(user.createdAt),
    },
    {
      key: 'actions',
      header: COPY.actions,
      align: 'right',
      render: (user) => {
        const isSelf = user.id === session?.user.id;
        return (
          <div className="record-actions record-actions-right">
            <button
              type="button"
              className="button button-view button-small"
              onClick={() => setDetail(user)}
              disabled={busy}
            >
              <Icon name="eye" size={15} />
              {COPY.view}
            </button>
            <button
              type="button"
              className="button button-edit button-small"
              onClick={() => openEdit(user)}
              disabled={busy}
            >
              <Icon name="edit" size={15} />
              {COPY.update}
            </button>
            <button
              type="button"
              className={`button button-small ${user.isActive ? 'button-deactivate' : 'button-activate'}`}
              onClick={() =>
                openLifecycle(user, user.isActive ? 'deactivate' : 'activate')
              }
              disabled={busy || (isSelf && user.isActive)}
              title={
                isSelf && user.isActive
                  ? t('မိမိကိုယ်ကို အသက်မဝင်စေ၍ မရပါ။')
                  : undefined
              }
            >
              <Icon name={user.isActive ? 'deactivate' : 'activate'} size={15} />
              {user.isActive
                ? t('အသက်မဝင်စေရန်')
                : t('အသက်ဝင်စေရန်')}
            </button>
          </div>
        );
      },
    },
  ];

  if (!isAdmin) {
    return <AccessDeniedPage />;
  }

  const formTitle =
    editor?.mode === 'edit'
      ? t('အသုံးပြုသူ အချက်အလက် ပြင်ဆင်ရန်')
      : t('အသုံးပြုသူ အသစ် ဖန်တီးရန်');

  const lifecycleTitle = lifecycle
    ? lifecycle.mode === 'activate'
      ? t('အသက်ဝင်စေရန်')
      : t('အသက်မဝင်စေရန်')
    : '';

  return (
    <>
      <PageHeader
        eyebrow={t('စီမံအုပ်ချုပ်ရေး မြင်ကွင်း')}
        title={t('အသုံးပြုသူများ')}
        description={t(
          'အသုံးပြုသူ မှတ်ပုံတင်ခြင်း၊ Role သတ်မှတ်ခြင်းနှင့် Status စီမံခြင်း။',
        )}
        actions={
          <Badge variant="danger">
            {t(
              'စီမံအုပ်ချုပ်သူသာ ဝင်ရောက်နိုင်ပါသည်။ လုပ်ဆောင်ချက်တိုင်းကို ဆာဗာမှ အတည်ပြုပါသည်။',
            )}
          </Badge>
        }
      />

      <PageSection
        title={t('အသုံးပြုသူ စာရင်း')}
        subtitle={t('လုံခြုံသော အသုံးပြုသူ အချက်အလက်')}
        actions={
          <button
            type="button"
            className="button button-primary"
            onClick={openCreate}
            disabled={busy}
          >
            <Icon name="plus" size={15} />
            {COPY.create}
          </button>
        }
      >
        <Alert
          variant="info"
          title={t('လုံခြုံသော အသုံးပြုသူ အချက်အလက်')}
        >
          {COPY.safeProjectionNote}
        </Alert>

        <FilterBar
          actions={
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setSearch('');
                setRoleFilter('');
                setStatusFilter('all');
                setDepartmentFilter('');
              }}
              disabled={
                !search && !roleFilter && statusFilter === 'all' && !departmentFilter
              }
            >
              {t('စစ်ထုတ်မှုများ ရှင်းလင်းပါ')}
            </button>
          }
        >
          <Field label={t('ရှာဖွေရန်')} htmlFor="user-search">
            <input
              id="user-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('အသုံးပြုသူအမည် ထည့်ပါ။')}
            />
          </Field>
          <Field label={t('အခန်းကဏ္ဍ')} htmlFor="user-role-filter">
            <select
              id="user-role-filter"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
            >
              <option value="">{t('အခန်းကဏ္ဍအားလုံး')}</option>
              {roles.map((role) => (
                <option value={String(role.id)} key={role.id}>
                  {formatRoleLabel(role.code)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={COPY.status} htmlFor="user-status-filter">
            <select
              id="user-status-filter"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as StatusFilter)
              }
            >
              <option value="all">{t('အခြေအနေအားလုံး')}</option>
              <option value="active">{COPY.active}</option>
              <option value="inactive">{COPY.inactive}</option>
            </select>
          </Field>
          <Field label={t('ဌာန')} htmlFor="user-department-filter">
            <select
              id="user-department-filter"
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
            >
              <option value="">{t('ဌာနအားလုံး')}</option>
              {departments.map((department) => (
                <option value={String(department.id)} key={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </Field>
        </FilterBar>

        <ErrorNotice error={directoryError} onRetry={reload} />

        {directoryLoading ? (
          <TableSkeleton rows={6} columns={8} />
        ) : (
          <DataTable
            columns={columns}
            data={pagedUsers}
            rowKey={(user) => user.id}
            emptyTitle={t('အသုံးပြုသူ မတွေ့ပါ')}
            emptyDescription={t('စစ်ထုတ်မှုများ ညှိပါ သို့မဟုတ် အသုံးပြုသူ အသစ် ထည့်ပါ။')}
          />
        )}

        <Pagination pagination={pagination} onPageChange={setPage} disabled={busy} />
      </PageSection>

      <Modal
        open={Boolean(editor)}
        onClose={() => setEditor(null)}
        title={formTitle}
        footer={
          <ModalFooter
            busy={busy}
            onCancel={() => setEditor(null)}
            submitLabel={editor?.mode === 'create' ? COPY.create : COPY.save}
            formId="user-form"
          />
        }
      >
        <form id="user-form" className="form-grid" onSubmit={handleFormSubmit}>
          {formError || error ? (
            <Alert variant="error" title={COPY.actionFailedTitle}>
              {formError ?? error}
            </Alert>
          ) : null}

          <Field
            label={t('အသုံးပြုသူအမည်')}
            htmlFor="user-form-username"
            required
          >
            <input
              id="user-form-username"
              value={form.username}
              maxLength={100}
              required
              onChange={(event) => updateForm('username', event.target.value)}
              placeholder={t('အသုံးပြုသူအမည် ထည့်ပါ။')}
            />
          </Field>
          <Field label={t('အမည်')} htmlFor="user-form-fullname" required>
            <input
              id="user-form-fullname"
              value={form.fullName}
              maxLength={150}
              required
              onChange={(event) => updateForm('fullName', event.target.value)}
            />
          </Field>
          <Field
            label={
              editor?.mode === 'create'
                ? t('စကားဝှက်')
                : t('စကားဝှက် အသစ် (ရွေးချယ်စရာ)')
            }
            htmlFor="user-form-password"
            required={editor?.mode === 'create'}
            hint={
              editor?.mode === 'create'
                ? t('စကားဝှက် ထည့်ပါ။')
                : t('မပြောင်းပါက ဗလာထားပါ။')
            }
          >
            <input
              id="user-form-password"
              type="password"
              value={form.password}
              required={editor?.mode === 'create'}
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              onChange={(event) => updateForm('password', event.target.value)}
            />
          </Field>
          <Field label={t('ရာထူး')} htmlFor="user-form-position">
            <input id="user-form-position" value={form.position} maxLength={150} onChange={(event) => updateForm('position', event.target.value)} placeholder={t('ရာထူး ထည့်ပါ။')} />
          </Field>
          <Field label={t('အီးမေးလ်')} htmlFor="user-form-email">
            <input
              id="user-form-email"
              type="email"
              value={form.email}
              maxLength={150}
              onChange={(event) => updateForm('email', event.target.value)}
            />
          </Field>
          <Field
            label={t('ဌာန')}
            htmlFor="user-form-department"
            required={showSectionControls}
          >
            <select
              id="user-form-department"
              value={form.departmentId}
              onChange={(event) => {
                const departmentId = event.target.value;
                setForm((current) => ({
                  ...current,
                  departmentId,
                  sectionId: '',
                  isResponsibleOfficer: false,
                }));
              }}
            >
              <option value="">{COPY.none}</option>
              {departments.map((department) => (
                <option value={String(department.id)} key={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={t('အခန်းကဏ္ဍ')}
            htmlFor="user-form-role"
            required
          >
            <select
              id="user-form-role"
              value={form.roleId}
              required
              onChange={(event) => {
                const roleId = event.target.value;
                setForm((current) => ({
                  ...current,
                  roleId,
                  sectionId: '',
                  isResponsibleOfficer: false,
                }));
              }}
            >
              <option value="">{t('အခန်းကဏ္ဍ ရွေးပါ')}</option>
              {roles.map((role) => (
                <option value={String(role.id)} key={role.id}>
                  {formatRoleLabel(role.code)}
                </option>
              ))}
            </select>
          </Field>
          {showSectionControls ? (
            <>
              <Field
                label={t('ဌာနခွဲ (ရွေးချယ်စရာ)')}
                htmlFor="user-form-section"
                hint={
                  !form.departmentId
                    ? t('ဦးစွာ ဌာန ရွေးချယ်ပါ။')
                    : t('ဌာနခွဲကို Organization > Section Assignments မှ နောက်ပိုင်းတွင် တာဝန်ခွဲဝေနိုင်ပါသည်။')
                }
              >
                <select
                  id="user-form-section"
                  value={form.sectionId}
                  disabled={!form.departmentId || availableSections.length === 0}
                  onChange={(event) =>
                    updateForm('sectionId', event.target.value)
                  }
                >
                  <option value="">{t('ဌာနခွဲ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
                  {availableSections.map((section) => (
                    <option value={String(section.id)} key={section.id}>
                      {`${section.code} — ${section.name}`}
                    </option>
                  ))}
                </select>
              </Field>
              {selectedRoleCode === 'officer' ? (
                <div className="checkbox-row">
                  <input
                    id="user-form-responsible"
                    type="checkbox"
                    checked={form.isResponsibleOfficer}
                    onChange={(event) =>
                      updateForm('isResponsibleOfficer', event.target.checked)
                    }
                  />
                  <label htmlFor="user-form-responsible">
                    {t('တာဝန်ခံ အရာရှိအဖြစ် သတ်မှတ်ရန်')}
                  </label>
                </div>
              ) : (
                <Alert variant="info">
                  {t('ဝန်ထမ်းများကို ပုံမှန် ဌာနခွဲဝင်အဖြစ် တာဝန်ပေးပါသည်။')}
                </Alert>
              )}
            </>
          ) : null}
          {editor?.mode === 'edit' ? (
            <Alert variant="info">
              {t('တာဝန်ခွဲဝေမှု ပြင်ဆင်ရန် Organization > Section Assignments ကို အသုံးပြုပါ။')}
            </Alert>
          ) : null}
          <Field
            label={COPY.reason}
            htmlFor="user-form-reason"
            required
            hint={t('စာရင်းစစ် မှတ်တမ်းအတွက် မဖြစ်မနေ လိုအပ်ပါသည်။')}
          >
            <textarea
              id="user-form-reason"
              value={form.reason}
              maxLength={500}
              required
              onChange={(event) => updateForm('reason', event.target.value)}
              placeholder={t('ဤပြောင်းလဲမှု ပြုလုပ်ရသည့် အကြောင်းရင်း ရေးပါ')}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.username} — ${detail.fullName}` : t('အသုံးပြုသူ အသေးစိတ်')}
        wide
      >
        {detail ? (
          <>
            <ReadOnlyNotice />
            <DetailGrid
              rows={[
                { label: 'ID', value: <span className="cell-pill">#{detail.id}</span> },
                { label: t('အသုံးပြုသူအမည်'), value: `@${detail.username}` },
                { label: t('အမည်'), value: detail.fullName },
                { label: t('ရာထူး'), value: detail.position ?? COPY.none },
                { label: t('အီးမေးလ်'), value: detail.email ?? COPY.none },
                {
                  label: t('ဌာန'),
                  value: detail.department
                    ? `${detail.department.code} — ${detail.department.name}`
                    : COPY.none,
                },
                {
                  label: t('အခန်းကဏ္ဍ'),
                  value: formatRoleLabel(detail.role?.code),
                },
                { label: COPY.status, value: <StatusBadge status={detail.isActive} /> },
                { label: t('ဖန်တီးသည့်အချိန်'), value: formatUtcDateTime(detail.createdAt) },
                { label: t('ပြင်ဆင်သည့်အချိန်'), value: formatUtcDateTime(detail.updatedAt) },
              ]}
            />
          </>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(lifecycle)}
        title={lifecycleTitle}
        message={
          <>
            <p>
              {t('{p0} အတွက် Status ပြောင်းလဲမှုကို အတည်ပြုပါ။', {
                p0: lifecycle?.user.username ?? '',
              })}
            </p>
            <Field
              label={COPY.reason}
              htmlFor="user-lifecycle-reason"
              required
              error={lifecycleError}
            >
              <textarea
                id="user-lifecycle-reason"
                value={lifecycleReason}
                maxLength={500}
                onChange={(event) => {
                  setLifecycleReason(event.target.value);
                  setLifecycleError(null);
                }}
                placeholder={t('ဤပြောင်းလဲမှု ပြုလုပ်ရသည့် အကြောင်းရင်း ရေးပါ')}
              />
            </Field>
            {error ? (
              <Alert variant="error" title={COPY.actionFailedTitle}>
                {error}
              </Alert>
            ) : null}
          </>
        }
        confirmLabel={
          lifecycle?.mode === 'activate'
            ? t('အသက်ဝင်စေရန်')
            : t('အသက်မဝင်စေရန်')
        }
        destructive={lifecycle?.mode === 'deactivate'}
        busy={busy}
        onConfirm={handleLifecycleConfirm}
        onClose={() => setLifecycle(null)}
      />
    </>
  );
}
