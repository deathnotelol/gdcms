import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  DataTable,
  ErrorNotice,
  Modal,
  Pagination,
  TableSkeleton,
  type DataTableColumn,
} from '../ui';
import { useDocumentOptions } from '../../hooks/useDocumentOptions';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { RecordContextTrail } from '../workflow/WorkflowTrail';
import { getErrorMessage } from '../../lib/api';
import { classificationLabel } from '../../lib/step6';
import { formatUtcDateTime } from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
import { displayOriginalFilename } from '../../lib/displayOriginalFilename';
import {
  canDownloadStep6,
  canPerformRoutineStep6,
  canPreviewStep6,
  caseFileLabel,
  caseLabel,
  departmentLabel,
  documentStatusLabel,
  formatFileSize,
  isDocumentMutable,
  isPreviewableMime,
  sectionLabel,
} from '../../lib/step6';
import {
  documentsApi,
  normalizeDocumentVersionQuery,
} from '../../services/documentsApi';
import type { QueryParams } from '../../types/api';
import type {
  DocumentRecord,
  DocumentVersion,
  DocumentVersionQuery,
} from '../../types/documents';
import {
  ClassificationBadge,
  ClassificationNotice,
  DocumentStatusBadge,
  OcrStatusBadge,
  SafeStep6UserCell,
  SecureFileNotice,
  Step6DetailGrid,
  Step6HistoryToolbar,
} from './Step6Bits';
import {
  ChangeDocumentStatusDialog,
  CreateDocumentClassificationRequestDialog,
  CreateDocumentVersionDialog,
  DownloadDocumentDialog,
  PreviewDocumentDialog,
  RenameDocumentDialog,
  UpdateDocumentDialog,
} from './DocumentForms';
import { CrossSectionAccessPanel } from './CrossSectionAccessPanel';

const DEFAULT_VERSION_QUERY: DocumentVersionQuery = {
  classification: '',
  version_number: '',
  uploaded_by: '',
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 10,
};

export function DocumentDetailDialog({
  documentId,
  roleCode,
  version = 0,
  onClose,
  onChanged,
}: {
  documentId: number;
  roleCode: string | null | undefined;
  version?: number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [record, setRecord] = useState<DocumentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [localVersion, setLocalVersion] = useState(0);
  const [versionQuery, setVersionQuery] =
    useState<DocumentVersionQuery>(DEFAULT_VERSION_QUERY);
  const [editOpen, setEditOpen] = useState(false);
  const [classificationRequestOpen, setClassificationRequestOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [fileVersionId, setFileVersionId] = useState<number | null>(null);

  const canMutate = canPerformRoutineStep6(roleCode);
  const canRequestClassification =
    (roleCode === 'officer' || roleCode === 'staff') &&
    record?.status === 'active' &&
    record.classification !== 'top_secret';
  const letterOptions = useDocumentOptions(canMutate);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError(null);
    documentsApi
      .get(documentId, controller.signal)
      .then((result) => {
        if (active) setRecord(result);
      })
      .catch((caught: unknown) => {
        if (active && !controller.signal.aborted) {
          setRecord(null);
          setLoadError(getErrorMessage(caught));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [documentId, version, localVersion]);

  useEffect(() => {
    setVersionQuery(DEFAULT_VERSION_QUERY);
  }, [documentId]);

  const versionFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      documentsApi.versions(documentId, normalizeDocumentVersionQuery(query), signal),
    [documentId],
  );
  const history = usePaginatedList<DocumentVersion>(versionFetcher, {
    ...versionQuery,
  });

  function refreshAll() {
    setLocalVersion((value) => value + 1);
    history.reload();
    onChanged();
  }

  function openDownload(versionId?: number | null) {
    setFileVersionId(versionId ?? null);
    setDownloadOpen(true);
  }

  function openPreview(versionId?: number | null) {
    setFileVersionId(versionId ?? null);
    setPreviewOpen(true);
  }

  const mutable = record ? isDocumentMutable(record) : false;
  const currentVersion = record?.current_version ?? null;
  const canDownload = record ? canDownloadStep6(roleCode, record.classification) : false;
  const canPreview =
    record &&
    currentVersion &&
    canPreviewStep6(roleCode, record.classification) &&
    isPreviewableMime(currentVersion.mime_type);
  const letterLabel = useMemo(() => {
    if (!record?.incoming_letter_id) return COPY.none;
    return (
      letterOptions.letters.find((item) => item.id === record.incoming_letter_id)
        ?.label ?? t('Incoming Letter မှတ်တမ်း')
    );
  }, [letterOptions.letters, record?.incoming_letter_id]);

  const versionColumns: DataTableColumn<DocumentVersion>[] = [
    {
      key: 'version',
      header: t('ဗားရှင်း'),
      render: (row) => (
        <span className="cell-stack">
          <strong>v{row.version_number}</strong>
          {record?.current_version_id === row.id ? (
            <span className="cell-muted">{t('လက်ရှိ')}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'classification',
      header: COPY.classification,
      render: (row) => <ClassificationBadge classification={row.classification} />,
    },
    {
      key: 'file',
      header: t('မူရင်းဖိုင်'),
      render: (row) => (
        <span className="cell-stack">
          <span>{displayOriginalFilename(row.original_filename)}</span>
          <span className="cell-muted">
            {t('ဖိုင်အရွယ်အစား')}: {formatFileSize(row.file_size)}
          </span>
        </span>
      ),
    },
    {
      key: 'ocr',
      header: COPY.ocrStatus,
      render: (row) => <OcrStatusBadge status={row.ocr_status} />,
    },
    {
      key: 'uploader',
      header: t('တင်သွင်းသူ'),
      render: (row) => <SafeStep6UserCell user={row.uploader} />,
    },
    {
      key: 'created',
      header: t('ဖန်တီးချိန် (MMT)'),
      render: (row) => (
        <span className="cell-stack">
          <span>{formatUtcDateTime(row.created_at)}</span>
          <span className="cell-muted">{COPY.reason}: {row.reason}</span>
        </span>
      ),
    },
    {
      key: 'actions',
      header: COPY.actions,
      align: 'right',
      render: (row) => (
        <div className="record-actions record-actions-right">
          <button
            type="button"
            className="button button-ghost button-small"
            onClick={() => openPreview(row.id)}
            disabled={
              !canPreviewStep6(roleCode, row.classification) ||
              !isPreviewableMime(row.mime_type)
            }
          >
            {t('ကြိုတင်ကြည့်ရှုရန်')}
          </button>
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={() => openDownload(row.id)}
            disabled={!canDownloadStep6(roleCode, row.classification)}
          >
            {t('ဖိုင်ရယူရန်')}
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={record ? `${record.document_number} — ${record.title}` : t('Document အသေးစိတ်')}
        wide
        footer={<button type="button" className="button button-secondary" onClick={onClose}>{COPY.close}</button>}
      >
        {loadError ? <ErrorNotice error={loadError} onRetry={() => setLocalVersion((v) => v + 1)} /> : null}
        {loading ? <TableSkeleton rows={6} columns={4} /> : null}
        {!loading && record ? (
          <>
            <RecordContextTrail
              items={[
                { label: t('စာရွက်စာတမ်း မော်ကွန်း'), to: '/documents' },
                { label: caseLabel(record.case, record.case_id), to: `/cases/${record.case_id}` },
                {
                  label: caseFileLabel(record.case_file, record.case_file_id),
                  to: `/case-files/${record.case_file_id}`,
                },
                { label: record.document_number },
              ]}
            />
            <div className="case-detail-toolbar">
              <div className="case-detail-badges">
                <ClassificationBadge classification={record.classification} />
                <DocumentStatusBadge status={record.status} />
              </div>
              <div className="record-actions">
                <button
                  type="button"
                  className="button button-ghost button-small"
                  onClick={() => openPreview(null)}
                  disabled={!canPreview}
                  title={
                    !canPreview
                      ? t('ဤဖိုင်အမျိုးအစား သို့မဟုတ် Classification အတွက် Preview မရနိုင်ပါ။')
                      : undefined
                  }
                >
                  {t('ကြိုတင်ကြည့်ရှုရန်')}
                </button>
                {canRequestClassification ? (
                  <button
                    type="button"
                    className="button button-primary button-small"
                    onClick={() => setClassificationRequestOpen(true)}
                  >
                    {t('Classification အဆင့်မြှင့်ရန် တင်ပြမည်')}
                  </button>
                ) : null}
                {canMutate ? (
                  <>
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => setRenameOpen(true)}
                      disabled={!mutable}
                    >
                      {t('ခေါင်းစဉ် ပြောင်းလဲရန်')}
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => setEditOpen(true)}
                      disabled={!mutable}
                    >
                      {COPY.update}
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => setVersionOpen(true)}
                      disabled={!mutable}
                    >
                      {t('Version ထည့်ရန်')}
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => setStatusOpen(true)}
                    >
                      {COPY.status}
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  className="button button-primary button-small"
                  onClick={() => openDownload(null)}
                  disabled={!canDownload}
                  title={
                    !canDownload
                      ? t('ဤ Role သို့မဟုတ် Classification အတွက် download ခွင့်မရှိပါ။')
                      : undefined
                  }
                >
                  {t('ဖိုင်ရယူရန်')}
                </button>
              </div>
            </div>

            <ClassificationNotice roleCode={roleCode} classification={record.classification} />
            <SecureFileNotice />

            <div className="case-detail-pane">
              <Step6DetailGrid
                rows={[
                  { label: t('စာရွက်စာတမ်းနံပါတ်'), value: record.document_number },
                  { label: t('ခေါင်းစဉ်'), value: record.title },
                  { label: COPY.classification, value: classificationLabel(record.classification) },
                  { label: COPY.status, value: documentStatusLabel(record.status) },
                  { label: t('ဌာန'), value: departmentLabel(record.department, record.department_id) },
                  { label: t('ဌာနခွဲ'), value: sectionLabel(record.section, record.section_id) },
                  { label: t('အမှု'), value: caseLabel(record.case, record.case_id) },
                  { label: t('အမှုဖိုင်'), value: caseFileLabel(record.case_file, record.case_file_id) },
                  { label: t('အဝင်စာ'), value: letterLabel },
                  {
                    label: t('လက်ရှိ Version'),
                    value: currentVersion
                      ? `v${currentVersion.version_number} · ${displayOriginalFilename(currentVersion.original_filename)}`
                      : COPY.none,
                  },
                  { label: t('ဖန်တီးသူ'), value: <SafeStep6UserCell user={record.creator} /> },
                  {
                    label: t('နောက်ဆုံး လုပ်ဆောင်သူ'),
                    value: <SafeStep6UserCell user={record.last_actor} fallback={COPY.none} />,
                  },
                  {
                    label: t('မော်ကွန်းတင်သူ'),
                    value: <SafeStep6UserCell user={record.archiver} fallback={COPY.none} />,
                  },
                  {
                    label: t('မော်ကွန်းတင်ချိန်'),
                    value: record.archived_at ? formatUtcDateTime(record.archived_at) : COPY.none,
                  },
                  { label: t('ဖော်ပြချက်'), value: record.description ?? COPY.none },
                  { label: t('ဖန်တီးချိန်'), value: formatUtcDateTime(record.created_at) },
                  { label: t('ပြင်ဆင်ချိန်'), value: formatUtcDateTime(record.updated_at) },
                ]}
              />

              <CrossSectionAccessPanel
                documentId={record.id}
                roleCode={roleCode}
                classification={record.classification}
                onChanged={refreshAll}
              />

              <div className="case-section-title" style={{ marginTop: '1rem' }}>
                <h3>{t('Version မှတ်တမ်း')}</h3>
                <p>{t('နည်းပညာဆိုင်ရာ သိုလှောင်မှု အချက်အလက်များကို မပြသပါ။ Version များသည် မပြောင်းလဲနိုင်ပါ။')}</p>
              </div>

              <Step6HistoryToolbar
                query={{
                  fromDate: versionQuery.fromDate,
                  toDate: versionQuery.toDate,
                  page: versionQuery.page,
                  limit: versionQuery.limit,
                }}
                onChange={(patch) =>
                  setVersionQuery((current) => ({ ...current, ...patch }))
                }
                onReset={() => setVersionQuery(DEFAULT_VERSION_QUERY)}
                onReload={history.reload}
              />
              {history.error ? (
                <ErrorNotice error={history.error} onRetry={history.reload} />
              ) : null}
              {history.loading ? <TableSkeleton rows={4} columns={5} /> : null}
              {!history.loading && !history.error ? (
                <DataTable
                  columns={versionColumns}
                  data={history.data}
                  rowKey={(row) => row.id}
                  emptyTitle={t('Version မရှိပါ')}
                  emptyDescription={t('ဤ Document အတွက် Version မှတ်တမ်း မတွေ့ပါ။')}
                />
              ) : null}
              <Pagination
                pagination={history.pagination}
                onPageChange={(page) =>
                  setVersionQuery((current) => ({ ...current, page }))
                }
                disabled={history.loading}
              />
            </div>
          </>
        ) : null}
      </Modal>

      <CreateDocumentClassificationRequestDialog open={classificationRequestOpen} record={record} onClose={() => setClassificationRequestOpen(false)} onCreated={refreshAll} />
      <UpdateDocumentDialog open={editOpen} record={record} onClose={() => setEditOpen(false)} onUpdated={refreshAll} />
      <RenameDocumentDialog open={renameOpen} record={record} onClose={() => setRenameOpen(false)} onRenamed={refreshAll} />
      <CreateDocumentVersionDialog open={versionOpen} record={record} onClose={() => setVersionOpen(false)} onCreated={refreshAll} />
      <ChangeDocumentStatusDialog open={statusOpen} record={record} onClose={() => setStatusOpen(false)} onChanged={refreshAll} />
      <DownloadDocumentDialog
        open={downloadOpen}
        record={record}
        versionId={fileVersionId}
        onClose={() => setDownloadOpen(false)}
        onDownloaded={refreshAll}
      />
      <PreviewDocumentDialog
        open={previewOpen}
        record={record}
        versionId={fileVersionId}
        onClose={() => setPreviewOpen(false)}
        onPreviewed={refreshAll}
      />
    </>
  );
}
