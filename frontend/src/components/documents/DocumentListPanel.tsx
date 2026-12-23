import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  DataTable,
  ErrorNotice,
  Pagination,
  TableSkeleton,
  type DataTableColumn,
} from '../ui';
import { useDocumentOptions } from '../../hooks/useDocumentOptions';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { COPY, t } from '../../lib/i18n';
import { displayOriginalFilename } from '../../lib/displayOriginalFilename';
import { formatUtcDateTime } from '../../lib/date';
import {
  canDownloadStep6,
  canPerformRoutineStep6,
  canPreviewStep6,
  caseFileLabel,
  caseLabel,
  departmentLabel,
  formatFileSize,
  isPreviewableMime,
} from '../../lib/step6';
import {
  documentsApi,
  normalizeDocumentListQuery,
} from '../../services/documentsApi';
import type { QueryParams } from '../../types/api';
import {
  DOCUMENT_STATUSES,
  SECURITY_CLASSIFICATIONS,
  type DocumentListQuery,
  type DocumentRecord,
  type DocumentStatus,
  type SecurityClassification,
} from '../../types/documents';
import { DocumentFilters } from './DocumentFilters';
import {
  ClassificationBadge,
  DocumentStatusBadge,
  SafeStep6UserCell,
  Step6CellStack,
  Step6ScopeNotice,
} from './Step6Bits';
import { DocumentDetailDialog } from './DocumentDetailDialog';
import {
  DownloadDocumentDialog,
  PreviewDocumentDialog,
} from './DocumentForms';

const DEFAULT_FILTERS: DocumentListQuery = {
  case_number: '',
  case_file_number: '',
  title: '',
  original_filename: '',
  status: '',
  classification: '',
  incoming_letter_id: '',
  case_id: '',
  case_file_id: '',
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

function restoreDocumentListFilters(locationState: unknown): DocumentListQuery {
  const state =
    locationState && typeof locationState === 'object' && !Array.isArray(locationState)
      ? (locationState as Record<string, unknown>)
      : {};
  const saved = state.documentListFilters;
  const values =
    saved && typeof saved === 'object' && !Array.isArray(saved)
      ? (saved as Record<string, unknown>)
      : {};

  const textValue = (key: string) =>
    typeof values[key] === 'string' ? (values[key] as string) : '';
  const enumValue = <T extends string>(
    value: unknown,
    allowed: readonly T[],
  ): T | '' =>
    typeof value === 'string' && allowed.includes(value as T)
      ? (value as T)
      : '';
  const numericValue = (value: unknown): number | '' => {
    if (typeof value === 'number') {
      return Number.isSafeInteger(value) && value > 0 ? value : '';
    }
    if (typeof value === 'string' && /^\d+$/.test(value)) {
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : '';
    }
    return '';
  };
  const pageValue = values.page;
  const limitValue = values.limit;

  return {
    ...DEFAULT_FILTERS,
    case_number: textValue('case_number'),
    case_file_number: textValue('case_file_number'),
    title: textValue('title'),
    original_filename: textValue('original_filename'),
    status: enumValue<DocumentStatus>(values.status, DOCUMENT_STATUSES),
    classification: enumValue<SecurityClassification>(
      values.classification,
      SECURITY_CLASSIFICATIONS,
    ),
    incoming_letter_id: numericValue(values.incoming_letter_id),
    case_id: numericValue(values.case_id),
    case_file_id: numericValue(values.case_file_id),
    fromDate: textValue('fromDate'),
    toDate: textValue('toDate'),
    page:
      typeof pageValue === 'number' && Number.isInteger(pageValue) && pageValue > 0
        ? pageValue
        : DEFAULT_FILTERS.page,
    limit:
      typeof limitValue === 'number' &&
      Number.isInteger(limitValue) &&
      limitValue > 0 &&
      limitValue <= 100
        ? limitValue
        : DEFAULT_FILTERS.limit,
  };
}

export function DocumentListPanel({
  roleCode,
  reloadSignal,
  mode = 'documents',
}: {
  roleCode: string | null | undefined;
  reloadSignal: number;
  mode?: 'documents' | 'search';
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [filters, setFilters] = useState<DocumentListQuery>(() =>
    restoreDocumentListFilters(location.state),
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [downloading, setDownloading] = useState<DocumentRecord | null>(null);
  const [previewing, setPreviewing] = useState<DocumentRecord | null>(null);
  const optionsEnabled = canPerformRoutineStep6(roleCode);
  const options = useDocumentOptions(optionsEnabled);

  const serverQuery = useMemo(
    () => ({
      case_number: filters.case_number,
      case_file_number: filters.case_file_number,
      title: filters.title,
      original_filename: filters.original_filename,
      status: filters.status,
      classification: filters.classification,
      incoming_letter_id: filters.incoming_letter_id,
      case_id: filters.case_id,
      case_file_id: filters.case_file_id,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      page: filters.page,
      limit: filters.limit,
    }),
    [
      filters.case_number,
      filters.case_file_number,
      filters.title,
      filters.original_filename,
      filters.status,
      filters.classification,
      filters.incoming_letter_id,
      filters.case_id,
      filters.case_file_id,
      filters.fromDate,
      filters.toDate,
      filters.page,
      filters.limit,
    ],
  );

  const fetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      documentsApi.list(normalizeDocumentListQuery(query), signal),
    [],
  );

  const list = usePaginatedList<DocumentRecord>(fetcher, serverQuery);

  useEffect(() => {
    if (reloadSignal > 0) {
      list.reload();
    }
  }, [reloadSignal, list.reload]);

  function applyFilters(nextFilters: DocumentListQuery) {
    setFilters(nextFilters);

    const currentState =
      location.state &&
      typeof location.state === 'object' &&
      !Array.isArray(location.state)
        ? (location.state as Record<string, unknown>)
        : {};

    navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
      },
      {
        replace: true,
        state: {
          ...currentState,
          documentListFilters: nextFilters,
        },
      },
    );
  }

  function patchFilters(patch: Partial<DocumentListQuery>) {
    applyFilters({ ...filters, ...patch });
  }

  function refreshAll() {
    list.reload();
    setDetailVersion((value) => value + 1);
  }

  function letterLabel(id: number | null): string {
    if (!id) return COPY.none;
    return (
      options.letters.find((item) => item.id === id)?.label ??
      t('အဝင်စာမှတ်တမ်း')
    );
  }

  const columns: DataTableColumn<DocumentRecord>[] = [
    {
      key: 'document',
      header: t('စာရွက်စာတမ်း'),
      width: '17%',
      dataLabel: t('စာရွက်စာတမ်း'),
      render: (row) => (
        <Step6CellStack
          primary={
            <button type="button" className="record-link" onClick={() => setSelectedId(row.id)}>
              {row.document_number}
            </button>
          }
          secondary={row.title}
        />
      ),
    },
    {
      key: 'classification',
      header: t('အမျိုးအစားခွဲခြားမှု / အခြေအနေ'),
      width: '12%',
      dataLabel: t('အမျိုးအစားခွဲခြားမှု / အခြေအနေ'),
      render: (row) => (
        <Step6CellStack
          primary={<ClassificationBadge classification={row.classification} />}
          secondary={<DocumentStatusBadge status={row.status} />}
        />
      ),
    },
    {
      key: 'scope',
      header: t('အမှု / အမှုဖိုင် / အဝင်စာ'),
      width: '28%',
      dataLabel: t('အမှု / အမှုဖိုင် / အဝင်စာ'),
      render: (row) => (
        <div className="cell-stack archive-scope-cell">
          <strong>{caseLabel(row.case, row.case_id)}</strong>
          <span className="cell-muted">
            {t('အမှုဖိုင်')}: {caseFileLabel(row.case_file, row.case_file_id)}
          </span>
          {row.incoming_letter_id ? (
            <span className="cell-muted">
              {t('အဝင်စာ')}: {letterLabel(row.incoming_letter_id)}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'version',
      header: t('ဗားရှင်း'),
      width: '15%',
      dataLabel: t('ဗားရှင်း'),
      render: (row) => (
        <Step6CellStack
          primary={row.current_version ? `v${row.current_version.version_number}` : '—'}
          secondary={
            row.current_version
              ? `${displayOriginalFilename(row.current_version.original_filename)} · ${formatFileSize(row.current_version.file_size)}`
              : departmentLabel(row.department, row.department_id)
          }
        />
      ),
    },
    {
      key: 'created',
      header: t('ဖန်တီးချိန် (MMT)'),
      width: '15%',
      dataLabel: t('ဖန်တီးချိန် (MMT)'),
      render: (row) => (
        <Step6CellStack
          primary={formatUtcDateTime(row.created_at)}
          secondary={<SafeStep6UserCell user={row.creator} />}
        />
      ),
    },
    {
      key: 'actions',
      header: COPY.actions,
      width: '13%',
      dataLabel: COPY.actions,
      align: 'right',
      render: (row) => {
        const canDownload = canDownloadStep6(roleCode, row.classification);
        const canPreview =
          row.current_version &&
          canPreviewStep6(roleCode, row.classification) &&
          isPreviewableMime(row.current_version.mime_type);
        return (
          <div className="record-actions record-actions-right archive-result-actions">
            <button type="button" className="button button-ghost button-small" onClick={() => setSelectedId(row.id)}>
              {COPY.view}
            </button>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => setPreviewing(row)}
              disabled={!canPreview}
              title={!canPreview ? t('ဤဖိုင်အမျိုးအစား သို့မဟုတ် Classification အတွက် Preview မရနိုင်ပါ။') : undefined}
            >
              {t('ကြိုတင်ကြည့်ရှုရန်')}
            </button>
            <button
              type="button"
              className="button button-primary button-small"
              onClick={() => setDownloading(row)}
              disabled={!canDownload}
              title={!canDownload ? t('ဤ Role သို့မဟုတ် Classification အတွက် download ခွင့်မရှိပါ။') : undefined}
            >
              {t('ဖိုင်ရယူရန်')}
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="document-list-workspace">
      <DocumentFilters
        filters={filters}
        options={options}
        onChange={patchFilters}
        onReset={() => applyFilters(DEFAULT_FILTERS)}
        onReload={list.reload}
      />
      <Step6ScopeNotice roleCode={roleCode} />
      {mode === 'documents' ? (
        <p className="case-helper-text">
          {t('အမှုနံပါတ်၊ အမှုဖိုင်နံပါတ်၊ ခေါင်းစဉ်နှင့် မူရင်းဖိုင်အမည် ရှာဖွေမှုများကို ဆာဗာတွင် စစ်ထုတ်ပါသည်။ ရလဒ်များသည် ခွင့်ပြုထားသော Scope အတွင်းသာ ဖြစ်ပါသည်။')}
        </p>
      ) : null}

      <section className="card case-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {mode === 'search' ? t('ရှာဖွေမှု ရလဒ်များ') : t('စာရွက်စာတမ်းများ')}
            </h2>
            {mode === 'documents' ? (
              <p className="card-subtitle">{t('မပြောင်းလဲနိုင်သော Version များပါဝင်သော Document မှတ်တမ်းများ။ ဖိုင် bytes ကို backend မှတစ်ဆင့်သာ ရယူပါသည်။')}</p>
            ) : null}
          </div>
        </div>
        <div className="card-body case-card-body">
          {list.error ? <ErrorNotice error={list.error} onRetry={list.reload} /> : null}
          {list.loading ? <TableSkeleton rows={6} columns={6} /> : null}
          {!list.loading && !list.error ? (
            <DataTable
              columns={columns}
              data={list.data}
              rowKey={(row) => row.id}
              variant="workspace"
              emptyTitle={t('Document မတွေ့ပါ')}
              emptyDescription={t('စစ်ထုတ်မှုများကို ပြင်ဆင်ပြီး ထပ်မံကြည့်ရှုပါ။')}
            />
          ) : null}
        </div>
        <Pagination pagination={list.pagination} onPageChange={(page) => patchFilters({ page })} disabled={list.loading} />
      </section>

      {selectedId ? (
        <DocumentDetailDialog
          documentId={selectedId}
          roleCode={roleCode}
          version={detailVersion}
          onClose={() => setSelectedId(null)}
          onChanged={refreshAll}
        />
      ) : null}

      <DownloadDocumentDialog open={Boolean(downloading)} record={downloading} onClose={() => setDownloading(null)} onDownloaded={refreshAll} />
      <PreviewDocumentDialog open={Boolean(previewing)} record={previewing} onClose={() => setPreviewing(null)} onPreviewed={refreshAll} />
    </div>
  );
}
