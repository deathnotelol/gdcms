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
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { formatUtcDateTime } from '../../lib/date';
import { COPY } from '../../lib/i18n';
import {
  documentsApi,
  normalizeDocumentListQuery,
} from '../../services/documentsApi';
import type { QueryParams } from '../../types/api';
import type { DocumentRecord } from '../../types/documents';
import { canPreviewStep6, isPreviewableMime } from '../../lib/step6';
import {
  ClassificationBadge,
  DocumentStatusBadge,
  Step6CellStack,
} from '../documents/Step6Bits';
import { DocumentDetailDialog } from '../documents/DocumentDetailDialog';
import { PreviewDocumentDialog } from '../documents/DocumentForms';

const DEFAULT_QUERY = { page: 1, limit: 10 };

/** Read-only view of backend-confirmed Documents for one Case File. */
export function CaseFileDocumentsPanel({
  caseId,
  caseFileId,
  roleCode,
  reloadSignal,
  canAddDocuments,
  onAddDocuments,
}: {
  caseId: number;
  caseFileId: number;
  roleCode: string | null | undefined;
  reloadSignal: number;
  canAddDocuments: boolean;
  onAddDocuments: () => void;
}) {
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [selectedDocumentId, setSelectedDocumentId] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState<DocumentRecord | null>(null);
  const queryParams = useMemo(
    () => ({ ...query, case_id: caseId, case_file_id: caseFileId }),
    [query, caseId, caseFileId],
  );

  const fetcher = useCallback(
    (request: QueryParams, signal: AbortSignal) =>
      documentsApi.list(normalizeDocumentListQuery(request), signal),
    [],
  );

  const list = usePaginatedList<DocumentRecord>(fetcher, queryParams);

  useEffect(() => {
    if (reloadSignal > 0) {
      list.reload();
    }
  }, [reloadSignal, list.reload]);

  const columns: DataTableColumn<DocumentRecord>[] = [
    {
      key: 'documentNumber',
      header: t('စာရွက်စာတမ်းနံပါတ်'),
      dataLabel: t('စာရွက်စာတမ်းနံပါတ်'),
      width: '20%',
      render: (row) => (
        <Step6CellStack
          primary={row.document_number}
          secondary={row.current_version?.original_filename ?? COPY.none}
        />
      ),
    },
    {
      key: 'title',
      header: t('ခေါင်းစဉ်'),
      dataLabel: t('ခေါင်းစဉ်'),
      width: '26%',
      render: (row) => row.title,
    },
    {
      key: 'classification',
      header: COPY.classification,
      dataLabel: COPY.classification,
      width: '16%',
      render: (row) => (
        <div className="cell-badges">
          <ClassificationBadge classification={row.classification} />
          <DocumentStatusBadge status={row.status} />
        </div>
      ),
    },
    {
      key: 'registered',
      header: t('မှတ်ပုံတင်ချိန်'),
      dataLabel: t('မှတ်ပုံတင်ချိန်'),
      width: '24%',
      render: (row) => formatUtcDateTime(row.created_at),
    },
    {
      key: 'actions',
      header: COPY.actions,
      dataLabel: '',
      align: 'right',
      width: '14%',
      render: (row) => {
        const canPreview =
          row.current_version &&
          canPreviewStep6(roleCode, row.classification) &&
          isPreviewableMime(row.current_version.mime_type);
        const actions: ActionItem[] = [
          {
            label: t('ကြည့်ရှုရန်'),
            icon: 'eye',
            tone: 'view',
            onClick: () => setSelectedDocumentId(row.id),
          },
          {
            label: t('Preview'),
            icon: 'documents',
            tone: 'neutral',
            disabled: !canPreview,
            onClick: () => setPreviewing(row),
          },
        ];
        return <RowActions items={actions} visibleCount={2} />;
      },
    },
  ];

  return (
    <div className="case-detail-pane case-file-documents">
      <div className="case-inline-header">
        <div>
          <strong>{t('ဆက်စပ် Document များ')}</strong>
          <p className="case-inline-subtitle">
            {t('ဆာဗာမှ အတည်ပြုထားသော ဆက်စပ်မှုများသာ ပြသပါသည်။')}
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
          {canAddDocuments ? (
            <button
              type="button"
              className="button button-primary button-small"
              onClick={onAddDocuments}
            >
              {t('Document များ ထည့်သွင်းရန်')}
            </button>
          ) : null}
        </div>
      </div>

      {list.error ? (
        <ErrorNotice error={list.error} onRetry={list.reload} />
      ) : null}
      {list.loading ? <TableSkeleton rows={3} columns={4} /> : null}
      {!list.loading && !list.error ? (
        <>
          {canAddDocuments && list.data.length === 0 ? (
            <div className="case-documents-empty-action">
              <div>
                <strong>{t('Document များ ထည့်သွင်းရန်')}</strong>
                <p>
                  {t('Document အသစ် အပ်လုဒ်လုပ်ပြီးနောက် ဤနေရာတွင် ပြသပါမည်။')}
                </p>
              </div>
              <button
                type="button"
                className="button button-primary"
                onClick={onAddDocuments}
              >
                {t('Document များ ထည့်သွင်းရန်')}
              </button>
            </div>
          ) : null}
          <DataTable
            columns={columns}
            data={list.data}
            rowKey={(row) => row.id}
            emptyTitle={t('ဤအမှုဖိုင်တွင် Document မရှိသေးပါ')}
            emptyDescription={t('Document အသစ် အပ်လုဒ်လုပ်ပြီးနောက် ဤနေရာတွင် ပြသပါမည်။')}
          />
          <Pagination
            pagination={list.pagination}
            onPageChange={(page) => setQuery((current) => ({ ...current, page }))}
            disabled={list.loading}
          />
        </>
      ) : null}

      {selectedDocumentId !== null ? (
        <DocumentDetailDialog
          documentId={selectedDocumentId}
          roleCode={roleCode}
          onClose={() => setSelectedDocumentId(null)}
          onChanged={list.reload}
        />
      ) : null}

      <PreviewDocumentDialog
        open={Boolean(previewing)}
        record={previewing}
        onClose={() => setPreviewing(null)}
        onPreviewed={list.reload}
      />
    </div>
  );
}
