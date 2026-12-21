import { useCallback, useEffect, useMemo, useState } from 'react';

import { t } from '../../lib/i18n';
import {
  DataTable,
  ErrorNotice,
  Pagination,
  RowActions,
  TableSkeleton,
  type ActionItem,
  type DataTableColumn,
} from '../ui';
import {
  CaseClassificationBadge,
  CaseFileStatusBadge,
  CellStack,
} from './CaseBits';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { formatUtcDate } from '../../lib/date';
import { COPY } from '../../lib/i18n';
import {
  canCreateCaseFiles,
  canMutateCaseFileUnderCase,
  generatedFileNumberLabel,
} from '../../lib/case-management';
import {
  casesApi,
  normalizeCaseFileListQuery,
} from '../../services/caseManagementApi';
import type {
  CaseFileRecord,
  CaseRecord,
} from '../../types/case-management';
import type { QueryParams } from '../../types/api';

const DEFAULT_QUERY = { page: 1, limit: 10 };

/**
 * Case Files belonging to one expanded Case row. Data is fetched only while
 * this panel is mounted, so a later expansion always reloads fresh data.
 */
export function CaseFileInlinePanel({
  caseRecord,
  roleCode,
  reloadSignal,
  onCreate,
  onOpenFile,
}: {
  caseRecord: CaseRecord;
  roleCode: string | null | undefined;
  reloadSignal: number;
  onCreate: () => void;
  onOpenFile: (fileId: number) => void;
}) {
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const queryParams = useMemo(() => ({ ...query }), [query]);

  const fetcher = useCallback(
    (request: QueryParams, signal: AbortSignal) =>
      casesApi.files(
        caseRecord.id,
        normalizeCaseFileListQuery(request),
        signal,
      ),
    [caseRecord.id],
  );

  const list = usePaginatedList<CaseFileRecord>(fetcher, queryParams);

  useEffect(() => {
    if (reloadSignal > 0) {
      list.reload();
    }
  }, [reloadSignal, list.reload]);

  const canCreate =
    canCreateCaseFiles(roleCode) &&
    canMutateCaseFileUnderCase(caseRecord.status);

  const columns: DataTableColumn<CaseFileRecord>[] = [
    {
      key: 'fileNumber',
      header: COPY.fileNumber,
      dataLabel: COPY.fileNumber,
      className: 'cf-col-number',
      width: '190px',
      render: (row) => (
        <CellStack
          primary={
            <button
              type="button"
              className="record-link"
              onClick={() => onOpenFile(row.id)}
            >
              {generatedFileNumberLabel(row.file_number, row.file_reference)}
            </button>
          }
          secondary={`#${row.sequence_no}`}
        />
      ),
    },
    {
      key: 'fileName',
      header: t('ဖိုင်အမည်'),
      dataLabel: t('ဖိုင်အမည်'),
      className: 'cf-col-name',
      render: (row) => row.file_name,
    },
    {
      key: 'workflow',
      header: COPY.status,
      dataLabel: COPY.status,
      className: 'cf-col-status',
      width: '150px',
      render: (row) => (
        <div className="cell-badges">
          <CaseFileStatusBadge status={row.status} />
        </div>
      ),
    },
    {
      key: 'classification',
      header: COPY.classification,
      dataLabel: COPY.classification,
      className: 'cf-col-classification',
      width: '120px',
      render: (row) => <CaseClassificationBadge classification={row.classification} />,
    },
    {
      key: 'dueDate',
      header: COPY.fileDueDate,
      dataLabel: COPY.fileDueDate,
      className: 'cf-col-date',
      width: '120px',
      render: (row) =>
        row.due_date ? formatUtcDate(row.due_date) : COPY.none,
    },
    {
      key: 'actions',
      header: COPY.actions,
      dataLabel: '',
      align: 'right',
      className: 'cf-col-actions',
      width: '90px',
      render: (row) => {
        const actions: ActionItem[] = [
          {
            label: t('ကြည့်ရှုရန်'),
            icon: 'eye',
            tone: 'view',
            onClick: () => onOpenFile(row.id),
          },
        ];
        return <RowActions items={actions} visibleCount={1} />;
      },
    },
  ];

  return (
    <section className="case-inline-panel" aria-label={t('ဆက်စပ် အမှုဖိုင်များ')}>
      <div className="case-inline-header">
        <div>
          <strong>{t('ဆက်စပ် အမှုဖိုင်များ')}</strong>
          <p className="case-inline-subtitle">
            {caseRecord.case_number} · {caseRecord.title}
          </p>
        </div>
        <div className="case-inline-actions">
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={list.reload}
            disabled={list.loading}
          >
            {COPY.refresh}
          </button>
          {canCreate ? (
            <button
              type="button"
              className="button button-primary button-small"
              onClick={onCreate}
            >
              {t('အမှုဖိုင် အသစ်')}
            </button>
          ) : null}
        </div>
      </div>

      {list.error ? (
        <ErrorNotice error={list.error} onRetry={list.reload} />
      ) : null}
      {list.loading ? <TableSkeleton rows={3} columns={5} /> : null}
      {!list.loading && !list.error ? (
        <>
          <DataTable
            columns={columns}
            data={list.data}
            rowKey={(row) => row.id}
            emptyTitle={t('ဤအမှုတွင် အမှုဖိုင် မရှိသေးပါ')}
            emptyDescription={t('အမှုဖိုင် အသစ် ထည့်သွင်းပြီးနောက် ဤနေရာတွင် ပြသပါမည်။')}
          />
          <Pagination
            pagination={list.pagination}
            onPageChange={(page) => setQuery((current) => ({ ...current, page }))}
            disabled={list.loading}
          />
        </>
      ) : null}
    </section>
  );
}
