import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';

import {
  Alert,
  Badge,
  DataTable,
  ErrorNotice,
  Field,
  Icon,
  Modal,
  PageHeader,
  Pagination,
  RowActions,
  SearchableSelect,
  TableSkeleton,
  type ActionItem,
  type DataTableColumn,
  type SearchableSelectOption,
} from '../../components/ui';
import {
  DepartmentPicker,
  NotesField,
  PageSection,
  ReasonField,
  ScopeNote,
} from '../../components/organization/OrganizationBits';
import {
  ProgressiveFilterBar,
  filterChip,
} from '../../components/organization/ProgressiveFilters';
import { useAuth } from '../../context/AuthContext';
import { useAction } from '../../hooks/useAction';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import { formatUtcDateTime } from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
import { canManageCaseTypes } from '../../lib/case-management';
import { formatRoleLabel } from '../../lib/navigation';
import {
  caseTypesApi,
  normalizeCaseTypeListQuery,
} from '../../services/caseManagementApi';
import type { QueryParams } from '../../types/api';
import type {
  CaseTypeListQuery,
  CaseTypeResponseDto,
} from '../../types/case-management';
import type { Department } from '../../types/organization';

type CaseTypeFormMode =
  | { kind: 'create' }
  | { kind: 'edit'; record: CaseTypeResponseDto };

type StatusAction = 'activate' | 'deactivate';

interface StatusTarget {
  record: CaseTypeResponseDto;
  action: StatusAction;
}

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function CaseTypeFormDialog({
  mode,
  departments,
  defaultDepartmentId,
  canChooseDepartment,
  onClose,
  onSaved,
}: {
  mode: CaseTypeFormMode;
  departments: Department[];
  defaultDepartmentId: number | null;
  canChooseDepartment: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [departmentId, setDepartmentId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run, clearError } = useAction();

  const record = mode.kind === 'edit' ? mode.record : null;

  useEffect(() => {
    setDepartmentId(
      String(record?.department_id ?? defaultDepartmentId ?? ''),
    );
    setCode(record?.code ?? '');
    setName(record?.name ?? '');
    setDescription(record?.description ?? '');
    setNotes('');
    setValidationError(null);
    clearError();
  }, [record, defaultDepartmentId, clearError]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (!record && !departmentId) {
      setValidationError(t('ဌာန ရွေးပါ'));
      return;
    }
    if (!record && !code.trim()) {
      setValidationError(t('အမှုအမျိုးအစား ကုဒ် ထည့်ပါ'));
      return;
    }
    if (!name.trim()) {
      setValidationError(t('အမှုအမျိုးအစား အမည် ထည့်ပါ'));
      return;
    }

    const result = record
      ? await run(
          () =>
            caseTypesApi.update(record.id, {
              name: name.trim(),
              description: description.trim(),
              notes: optional(notes),
            }),
          {
            title: t('အမှုအမျိုးအစား ပြင်ဆင်ပြီး'),
            message: t('အပြောင်းအလဲများကို မှတ်တမ်းတင်ပါသည်။'),
          },
        )
      : await run(
          () =>
            caseTypesApi.create({
              department_id: Number(departmentId),
              code: code.trim(),
              name: name.trim(),
              description: description.trim(),
              notes: optional(notes),
            }),
          {
            title: t('အမှုအမျိုးအစား ဖန်တီးပြီး'),
            message: t('အမှုမှတ်ပုံတင်ရန်အတွက် အသုံးပြုနိုင်ပါသည်။'),
          },
        );

    if (result) {
      onSaved();
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={
        record
          ? t('အမှုအမျိုးအစား ပြင်ဆင်ရန်')
          : t('အမှုအမျိုးအစား အသစ် ဖန်တီးရန်')
      }
      footer={
        <>
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={busy}
          >
            {COPY.cancel}
          </button>
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden="true" /> : null}
            {record ? COPY.update : t('ဖန်တီးရန်')}
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        {validationError || error ? (
          <div className="case-form-alert">
            <Alert variant="error" title={COPY.actionFailedTitle}>
              {validationError ?? error}
            </Alert>
          </div>
        ) : null}

        {record ? (
          <Field label={t('ကုဒ်')} htmlFor="case-type-code-readonly">
            <input id="case-type-code-readonly" value={record.code} disabled />
          </Field>
        ) : null}

        {!record ? (
          <DepartmentPicker
            id="case-type-department"
            value={departmentId}
            onChange={setDepartmentId}
            departments={departments}
            disabled={lookupsDisabled(departments, canChooseDepartment)}
            required
            label={t('ဌာန')}
            placeholder={t('ဌာန ရွေးပါ')}
            hint={
              canChooseDepartment
                ? undefined
                : t('သင့်အကောင့်မှ သတ်မှတ်ထားသော ဌာနအတွင်းသာ ဖန်တီးနိုင်ပါသည်။')
            }
          />
        ) : null}

        {!record ? (
          <Field label={t('ကုဒ်')} htmlFor="case-type-code" required>
            <input
              id="case-type-code"
              value={code}
              maxLength={50}
              onChange={(event) => setCode(event.target.value)}
              placeholder={t('ဥပမာ — APPEAL')}
            />
          </Field>
        ) : null}

        <Field label={t('အမည်')} htmlFor="case-type-name" required>
          <input
            id="case-type-name"
            value={name}
            maxLength={150}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('အမှုအမျိုးအစား အမည်')}
          />
        </Field>

        <Field label={t('ဖော်ပြချက်')} htmlFor="case-type-description">
          <textarea
            id="case-type-description"
            value={description}
            maxLength={5000}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t('အမှုအမျိုးအစားအကြောင်း အကျဉ်း')}
          />
        </Field>

        <NotesField id="case-type-notes" value={notes} onChange={setNotes} />
      </form>
    </Modal>
  );
}

function lookupsDisabled(
  departments: readonly unknown[],
  canChooseDepartment: boolean,
): boolean {
  return !canChooseDepartment || departments.length === 0;
}

function CaseTypeStatusDialog({
  target,
  onClose,
  onSaved,
}: {
  target: StatusTarget;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run, clearError } = useAction();

  useEffect(() => {
    setReason('');
    setNotes('');
    setValidationError(null);
    clearError();
  }, [target.record.id, target.action, clearError]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (!reason.trim()) {
      setValidationError(t('အကြောင်းပြချက် ထည့်ပါ'));
      return;
    }

    const result = await run(
      () =>
        target.action === 'activate'
          ? caseTypesApi.activate(target.record.id, {
              reason: reason.trim(),
              notes: optional(notes),
            })
          : caseTypesApi.deactivate(target.record.id, {
              reason: reason.trim(),
              notes: optional(notes),
            }),
      {
        title:
          target.action === 'activate'
            ? t('အမှုအမျိုးအစား အသက်ဝင်ပြီး')
            : t('အမှုအမျိုးအစား အသက်မဝင်တော့ပါ'),
        message: t('အခြေအနေ ပြောင်းလဲမှုကို မှတ်တမ်းတင်ပါသည်။'),
      },
    );

    if (result) {
      onSaved();
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={
        target.action === 'activate'
          ? t('အမှုအမျိုးအစား အသက်ဝင်စေရန်')
          : t('အမှုအမျိုးအစား အသက်မဝင်စေရန်')
      }
      footer={
        <>
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={busy}
          >
            {COPY.cancel}
          </button>
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden="true" /> : null}
            {target.action === 'activate' ? t('အသက်ဝင်စေရန်') : t('အသက်မဝင်စေရန်')}
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        {validationError || error ? (
          <div className="case-form-alert">
            <Alert variant="error" title={COPY.actionFailedTitle}>
              {validationError ?? error}
            </Alert>
          </div>
        ) : null}
        <Alert variant="info" title={t('အမှုအမျိုးအစား')}>
          {`${target.record.code} — ${target.record.name}`}
        </Alert>
        <ReasonField id="case-type-status-reason" value={reason} onChange={setReason} />
        <NotesField id="case-type-status-notes" value={notes} onChange={setNotes} />
      </form>
    </Modal>
  );
}

export function CaseTypesPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const actorDepartmentId = session?.user.departmentId ?? null;
  const manager = canManageCaseTypes(roleCode);
  const canScopeAll =
    roleCode === 'system_administrator' || roleCode === 'executive_officer';
  const scopedDepartmentId = canScopeAll ? null : actorDepartmentId;
  const lookups = usePhase4Lookups();

  const defaultFilters: CaseTypeListQuery = {
    department_id: scopedDepartmentId ?? '',
    is_active: '',
    search: '',
    page: 1,
    limit: 20,
  };
  const [filters, setFilters] = useState<CaseTypeListQuery>(defaultFilters);

  const fetchCaseTypes = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      caseTypesApi.list(normalizeCaseTypeListQuery(query), signal),
    [],
  );
  const listQuery = useMemo<QueryParams>(() => ({ ...filters }), [filters]);
  const list = usePaginatedList<CaseTypeResponseDto>(fetchCaseTypes, listQuery);

  const [formMode, setFormMode] = useState<CaseTypeFormMode | null>(null);
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);

  function patch(patchValue: Partial<CaseTypeListQuery>) {
    setFilters((current) => ({ ...current, ...patchValue }));
  }

  const statusOptions: SearchableSelectOption[] = [
    { value: 'true', label: t('အသက်ဝင်') },
    ...(roleCode === 'staff'
      ? []
      : [{ value: 'false', label: t('အသက်မဝင်') }]),
  ];

  const departmentById = new Map(
    lookups.departments.map((department) => [department.id, department]),
  );
  const selectedDepartment =
    filters.department_id !== ''
      ? departmentById.get(Number(filters.department_id))
      : undefined;

  function departmentLabel(departmentId: number): string {
    const department = departmentById.get(departmentId);
    return department ? `${department.code} — ${department.name}` : t('ဌာန မတွေ့ပါ');
  }

  const activeFilters = [
    filterChip('search', t('ရှာဖွေရန်'), filters.search, () =>
      patch({ search: '', page: 1 }),
    ),
    filterChip('department', t('ဌာန'), selectedDepartment ? `${selectedDepartment.code} — ${selectedDepartment.name}` : '', () =>
      patch({ department_id: scopedDepartmentId ?? '', page: 1 }),
    ),
    filterChip(
      'is_active',
      t('အခြေအနေ'),
      filters.is_active === true
        ? t('အသက်ဝင်')
        : filters.is_active === false
          ? t('အသက်မဝင်')
          : '',
      () => patch({ is_active: '', page: 1 }),
    ),
  ];

  const columns: DataTableColumn<CaseTypeResponseDto>[] = [
    {
      key: 'type',
      header: t('အမှုအမျိုးအစား'),
      dataLabel: t('အမှုအမျိုးအစား'),
      width: '32%',
      render: (row) => (
        <span className="cell-stack">
          <strong>{row.name}</strong>
          <span className="cell-muted">{row.code}</span>
        </span>
      ),
      title: (row) => `${row.code} — ${row.name}`,
    },
    {
      key: 'department',
      header: t('ဌာန'),
      dataLabel: t('ဌာန'),
      width: '22%',
      render: (row) => <span>{departmentLabel(row.department_id)}</span>,
    },
    {
      key: 'status',
      header: t('အခြေအနေ'),
      dataLabel: t('အခြေအနေ'),
      width: '14%',
      render: (row) => (
        <Badge variant={row.is_active ? 'success' : 'neutral'}>
          {row.is_active ? t('အသက်ဝင်') : t('အသက်မဝင်')}
        </Badge>
      ),
    },
    {
      key: 'audit',
      header: t('ဖန်တီးချိန်'),
      dataLabel: t('ဖန်တီးချိန်'),
      width: '18%',
      render: (row) => (
        <span className="cell-muted">{formatUtcDateTime(row.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: COPY.actions,
      dataLabel: COPY.actions,
      width: '14%',
      align: 'right',
      render: (row) => {
        const editable =
          manager &&
          (canScopeAll || row.department_id === actorDepartmentId);
        if (!editable) {
          return <span className="cell-muted">{COPY.readOnlyView}</span>;
        }

        const items: ActionItem[] = [
          {
            label: COPY.update,
            icon: 'edit',
            tone: 'primary',
            onClick: () => setFormMode({ kind: 'edit', record: row }),
          },
          row.is_active
            ? {
                label: t('အသက်မဝင်စေရန်'),
                icon: 'deactivate',
                tone: 'warning',
                onClick: () =>
                  setStatusTarget({ record: row, action: 'deactivate' }),
              }
            : {
                label: t('အသက်ဝင်စေရန်'),
                icon: 'activate',
                tone: 'success',
                onClick: () =>
                  setStatusTarget({ record: row, action: 'activate' }),
              },
        ];

        return <RowActions items={items} visibleCount={2} />;
      },
    },
  ];

  return (
    <div className="org-workspace org-workspace-exec case-workspace">
      <PageHeader
        eyebrow={t('အမှု လုပ်ငန်းခွင်')}
        title={t('အမှုအမျိုးအစား စီမံခန့်ခွဲမှု')}
        description={t('အမှုမှတ်ပုံတင်ရာတွင် သုံးမည့် အမှုအမျိုးအစားများကို ဌာနအလိုက် ပြင်ဆင်ပြီး အသက်ဝင်/မဝင် အခြေအနေကို စီမံပါ။')}
        variant="workspace"
        actions={
          <>
            <Badge variant={manager ? 'brand' : 'info'}>
              {formatRoleLabel(roleCode)}
            </Badge>
            {manager ? (
              <button
                type="button"
                className="button button-primary"
                onClick={() => setFormMode({ kind: 'create' })}
              >
                {t('အမှုအမျိုးအစား အသစ် ဖန်တီးရန်')}
              </button>
            ) : null}
          </>
        }
      />

      <ScopeNote variant="workspace">
        {manager
          ? t('အမှုအမျိုးအစားများကို သင့်ဌာနအတွင်းသာ ပြင်ဆင်နိုင်ပါသည်။ နောက်ဆုံး ခွင့်ပြုချက်ကို ဆာဗာမှ ပြုလုပ်ပါသည်။')
          : t('ခွင့်ပြုထားသော အမှုအမျိုးအစားများကိုသာ ဖတ်ရှုနိုင်ပါသည်။')}
      </ScopeNote>

      <ProgressiveFilterBar
        search={
          <Field label={t('ရှာဖွေရန်')} htmlFor="case-type-filter-search">
            <span className="case-search-control">
              <input
                id="case-type-filter-search"
                type="search"
                value={filters.search ?? ''}
                placeholder={t('ကုဒ် သို့မဟုတ် အမည်ဖြင့် ရှာဖွေရန်')}
                onChange={(event) =>
                  patch({ search: event.target.value, page: 1 })
                }
              />
              {filters.search ? (
                <button
                  type="button"
                  className="case-search-clear"
                  aria-label={t('ရှာဖွေမှု ရှင်းလင်းရန်')}
                  title={t('ရှာဖွေမှု ရှင်းလင်းရန်')}
                  onClick={() => patch({ search: '', page: 1 })}
                >
                  ×
                </button>
              ) : null}
            </span>
          </Field>
        }
        quickFilters={
          <Field label={COPY.status} htmlFor="case-type-filter-status">
            <SearchableSelect
              id="case-type-filter-status"
              value={filters.is_active === '' ? '' : String(filters.is_active)}
              onChange={(value) =>
                patch({
                  is_active: value === '' ? '' : value === 'true',
                  page: 1,
                })
              }
              options={statusOptions}
              placeholder={t('အခြေအနေ အားလုံး')}
            />
          </Field>
        }
        advancedFilters={
          canScopeAll ? (
            <DepartmentPicker
              id="case-type-filter-department"
              value={String(filters.department_id ?? '')}
              onChange={(value) =>
                patch({
                  department_id: value ? Number(value) : '',
                  page: 1,
                })
              }
              departments={lookups.departments}
              disabled={lookups.loading}
              label={t('ဌာန')}
              placeholder={t('ဌာန အားလုံး')}
            />
          ) : null
        }
        activeFilters={activeFilters}
        onClearAll={() =>
          setFilters({ ...defaultFilters, search: '', is_active: '' })
        }
        onResetAdvanced={() =>
          setFilters({ ...defaultFilters, search: '', is_active: '' })
        }
        actions={
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              list.reload();
              if (filters.page !== 1) {
                patch({ page: 1 });
              }
            }}
          >
            <Icon name="refresh" size={14} />
            {COPY.refresh}
          </button>
        }
      />

      <PageSection
        variant="workspace"
        title={t('အမှုအမျိုးအစား မှတ်တမ်း')}
        subtitle={t('အသက်ဝင်သော အမှုအမျိုးအစားများကို အမှုမှတ်ပုံတင်ရာတွင် ရွေးချယ်နိုင်ပါသည်။')}
        actions={
          <Badge variant="neutral">
            {`${t('စုစုပေါင်း')} ${list.pagination.total ?? 0}`}
          </Badge>
        }
      >
        {list.error ? (
          <ErrorNotice
            error={list.error}
            onRetry={list.reload}
            variant="workspace"
          />
        ) : null}
        {list.loading ? (
          <TableSkeleton rows={6} columns={5} variant="workspace" />
        ) : (
          <>
            <DataTable
              variant="workspace"
              columns={columns}
              data={list.data}
              rowKey={(row) => row.id}
              emptyTitle={t('အမှုအမျိုးအစား မတွေ့ပါ')}
              emptyDescription={t('စစ်ထုတ်မှုများကို ပြင်ဆင်ပြီး ထပ်မံကြည့်ရှုပါ။')}
            />
            <Pagination
              variant="workspace"
              pagination={list.pagination}
              onPageChange={(page) => patch({ page })}
              disabled={list.loading}
            />
          </>
        )}
      </PageSection>

      {formMode ? (
        <CaseTypeFormDialog
          mode={formMode}
          departments={lookups.departments}
          defaultDepartmentId={actorDepartmentId}
          canChooseDepartment={canScopeAll}
          onClose={() => setFormMode(null)}
          onSaved={() => {
            setFormMode(null);
            list.reload();
          }}
        />
      ) : null}

      {statusTarget ? (
        <CaseTypeStatusDialog
          target={statusTarget}
          onClose={() => setStatusTarget(null)}
          onSaved={() => {
            setStatusTarget(null);
            list.reload();
          }}
        />
      ) : null}
    </div>
  );
}
