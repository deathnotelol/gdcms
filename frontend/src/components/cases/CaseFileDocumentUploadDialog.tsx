import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';

import { Alert, Field, Modal } from '../ui';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../lib/api';
import { COPY, t } from '../../lib/i18n';
import {
  classificationLabel,
  generatedFileNumberLabel,
} from '../../lib/case-management';
import { formatFileSize, stricterClassification } from '../../lib/step6';
import { documentsApi } from '../../services/documentsApi';
import { ACCEPTED_DOCUMENT_FILES } from '../documents/DocumentForms';
import {
  SECURITY_CLASSIFICATIONS,
  type DocumentRecord,
  type SecurityClassification,
} from '../../types/documents';
import type { CaseFileRecord } from '../../types/case-management';

type UploadStatus = 'pending' | 'uploading' | 'success' | 'failed';

interface UploadItem {
  key: string;
  file: File;
  title: string;
  classification: SecurityClassification;
  status: UploadStatus;
  progress?: number;
  error?: string;
  document?: DocumentRecord;
}

export interface CaseFileUploadResult {
  succeeded: number;
  failed: number;
  documents: DocumentRecord[];
}

function titleFromFile(file: File): string {
  return file.name.replace(/\.[^.]+$/, '') || file.name;
}

/**
 * Shared Document-selection and upload state. It is used by both the
 * existing-Case upload dialog and the single-submission Case File wizard.
 * The backend still performs every authorization, scope and storage check.
 */
export function useCaseFileDocumentUpload(classification: SecurityClassification) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploadInFlight = useRef(false);

  const allowedClassifications = useMemo(
    () =>
      SECURITY_CLASSIFICATIONS.filter(
        (value) => stricterClassification(classification, value) === value,
      ),
    [classification],
  );

  const reset = useCallback(() => {
    if (uploadInFlight.current) {
      return;
    }
    setItems([]);
    setReason('');
    setNotes('');
    setBusy(false);
    setError(null);
  }, []);

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const selected = Array.from(files ?? []);
      if (selected.length === 0) {
        return;
      }
      setItems((current) => [
        ...current,
        ...selected.map((file, index) => ({
          key: `${Date.now()}-${index}-${file.name}-${file.size}-${Math.random()}`,
          file,
          title: titleFromFile(file),
          classification,
          status: 'pending' as const,
        })),
      ]);
      setError(null);
    },
    [classification],
  );

  const patchItem = useCallback((key: string, patch: Partial<UploadItem>) => {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((current) =>
      current.filter((item) => item.key !== key && item.status !== 'success'),
    );
  }, []);

  const applyClassification = useCallback(
    (value: SecurityClassification) => {
      setItems((current) =>
        current.map((item) =>
          item.status === 'success'
            ? item
            : { ...item, classification: value },
        ),
      );
    },
    [],
  );

  const pendingCount = items.filter(
    (item) => item.status === 'pending' || item.status === 'failed',
  ).length;
  const successCount = items.filter((item) => item.status === 'success').length;
  const failedCount = items.filter((item) => item.status === 'failed').length;
  const hasFiles = items.length > 0;

  const uploadDocuments = useCallback(
    async (caseFileId: number): Promise<CaseFileUploadResult> => {
      if (uploadInFlight.current) {
        return { succeeded: 0, failed: 0, documents: [] };
      }

      const targets = items.filter((item) => item.status !== 'success');
      if (targets.length === 0) {
        return { succeeded: 0, failed: 0, documents: [] };
      }

      uploadInFlight.current = true;
      setBusy(true);
      setError(null);
      const documents: DocumentRecord[] = [];
      let succeeded = 0;
      let failed = 0;

      try {
        for (const target of targets) {
          patchItem(target.key, {
            status: 'uploading',
            progress: 0,
            error: undefined,
          });
          try {
            const document = await documentsApi.upload(
              {
                title: target.title.trim() || titleFromFile(target.file),
                classification: target.classification,
                case_file_id: caseFileId,
                reason: reason.trim(),
                ...(notes.trim() ? { notes: notes.trim() } : {}),
              },
              target.file,
              (percent) => patchItem(target.key, { progress: percent }),
            );
            succeeded += 1;
            documents.push(document);
            patchItem(target.key, {
              status: 'success',
              progress: 100,
              document,
            });
          } catch (caught: unknown) {
            failed += 1;
            patchItem(target.key, {
              status: 'failed',
              error: getErrorMessage(caught),
            });
          }
        }

        return { succeeded, failed, documents };
      } finally {
        uploadInFlight.current = false;
        setBusy(false);
      }
    },
    [items, notes, patchItem, reason],
  );

  return {
    items,
    reason,
    notes,
    busy,
    error,
    allowedClassifications,
    pendingCount,
    successCount,
    failedCount,
    hasFiles,
    setReason,
    setNotes,
    setError,
    addFiles,
    patchItem,
    removeItem,
    applyClassification,
    uploadDocuments,
    reset,
  };
}

/** The reusable Step 2 fields, shared by creation and existing-Case upload. */
export function CaseFileDocumentUploadFields({
  controller,
  contextLabel,
  disabled = false,
}: {
  controller: ReturnType<typeof useCaseFileDocumentUpload>;
  contextLabel?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <>
      <Alert variant="info" title={t('မှတ်ပုံတင်ပြီး Document များ')}>
        {t('ယခင်က မှတ်ပုံတင်ထားပြီးသော Document ကို ဤနေရာမှ ချိတ်ဆက်၍ မရပါ။ ဤအမှုဖိုင်အတွက် ဖိုင်အသစ်ကိုသာ အပ်လုဒ်လုပ်ပါ။')}
      </Alert>

      {contextLabel ? <p className="case-upload-context">{contextLabel}</p> : null}

      {controller.error ? (
        <div className="case-form-alert">
          <Alert variant="error" title={COPY.actionFailedTitle}>
            {controller.error}
          </Alert>
        </div>
      ) : null}

      <Field
        label={t('ဖိုင်များ ရွေးချယ်ရန်')}
        htmlFor="case-file-document-files"
        required
        hint={t('ဖိုင်တစ်ခုထက်ပို၍ ရွေးနိုင်ပါသည်။ ဖိုင်တစ်ခုချင်းစီကို သီးခြား Document အဖြစ် မှတ်ပုံတင်ပါသည်။')}
      >
        {/*
          Selected Files are copied into React state, then the DOM value is
          cleared so the same file can be chosen again. Native `required`
          would validate the cleared FileList, not that state, and block submit.
          The submit handlers validate controller.items instead.
        */}
        <input
          id="case-file-document-files"
          type="file"
          multiple
          accept={ACCEPTED_DOCUMENT_FILES}
          disabled={disabled || controller.busy}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            controller.addFiles(event.target.files ?? []);
            event.target.value = '';
          }}
        />
      </Field>

      {controller.items.length > 0 ? (
        <div className="case-upload-items">
          {controller.items.map((item) => (
            <div className="case-upload-item" key={item.key}>
              <div className="case-upload-item-head">
                <strong>{item.file.name}</strong>
                <span className="case-upload-file-meta">
                  {formatFileSize(item.file.size)}
                </span>
                <span className={`case-upload-status case-upload-status-${item.status}`}>
                  {item.status === 'success'
                    ? t('ပြီးဆုံးပြီ')
                    : item.status === 'failed'
                      ? t('မအောင်မြင်ပါ')
                      : item.status === 'uploading'
                        ? t('အပ်လုဒ်လုပ်နေသည်')
                        : t('စောင့်ဆိုင်းနေသည်')}
                </span>
                {item.status !== 'success' ? (
                  <button
                    type="button"
                    className="case-upload-remove"
                    aria-label={`${t('ဖယ်ရှားရန်')} ${item.file.name}`}
                    disabled={controller.busy || item.status === 'uploading'}
                    onClick={() => controller.removeItem(item.key)}
                  >
                    ×
                  </button>
                ) : null}
              </div>
              {item.status === 'uploading' && item.progress !== undefined ? (
                <div className="case-upload-progress">
                  <progress value={item.progress} max={100}>
                    {item.progress}%
                  </progress>
                </div>
              ) : null}
              {item.document ? (
                <p className="case-upload-document-number">
                  {item.document.document_number}
                </p>
              ) : null}
              {item.error ? (
                <p className="case-upload-error">{item.error}</p>
              ) : null}
              {item.status !== 'success' ? (
                <div className="case-upload-item-fields">
                  <Field
                    label={t('ခေါင်းစဉ်')}
                    htmlFor={`case-doc-title-${item.key}`}
                    required
                  >
                    <input
                      id={`case-doc-title-${item.key}`}
                      value={item.title}
                      maxLength={255}
                      disabled={controller.busy || item.status === 'uploading'}
                      onChange={(event) =>
                        controller.patchItem(item.key, { title: event.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label={COPY.classification}
                    htmlFor={`case-doc-classification-${item.key}`}
                    required
                  >
                    <select
                      id={`case-doc-classification-${item.key}`}
                      value={item.classification}
                      disabled={controller.busy || item.status === 'uploading'}
                      onChange={(event) =>
                        controller.patchItem(item.key, {
                          classification: event.target.value as SecurityClassification,
                        })
                      }
                    >
                      {controller.allowedClassifications.map((value) => (
                        <option key={value} value={value}>
                          {classificationLabel(value)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <Field label={COPY.reason} htmlFor="case-file-doc-reason" required>
        <textarea
          id="case-file-doc-reason"
          value={controller.reason}
          maxLength={500}
          disabled={disabled || controller.busy}
          onChange={(event) => controller.setReason(event.target.value)}
        />
      </Field>
      <Field label={COPY.notes} htmlFor="case-file-doc-notes">
        <textarea
          id="case-file-doc-notes"
          value={controller.notes}
          maxLength={2000}
          disabled={disabled || controller.busy}
          onChange={(event) => controller.setNotes(event.target.value)}
        />
      </Field>

      {controller.successCount > 0 || controller.failedCount > 0 ? (
        <p className="case-upload-summary">
          {t('အောင်မြင်သည် {p0} · မအောင်မြင်သည် {p1}', {
            p0: controller.successCount,
            p1: controller.failedCount,
          })}
        </p>
      ) : null}
    </>
  );
}

/** Add more Documents to an existing Case File; the Case File id is fixed. */
export function CaseFileDocumentUploadDialog({
  open,
  caseFile,
  onClose,
  onUploaded,
}: {
  open: boolean;
  caseFile: CaseFileRecord | null;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const toast = useToast();
  const upload = useCaseFileDocumentUpload(caseFile?.classification ?? 'internal');
  const submitInFlight = useRef(false);

  useEffect(() => {
    if (open && caseFile) {
      submitInFlight.current = false;
      upload.reset();
    }
  }, [open, caseFile, upload.reset]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!caseFile || upload.busy || submitInFlight.current) {
      return;
    }
    if (!upload.hasFiles) {
      upload.setError(t('ဖိုင်တစ်ခုမျှ ရွေးမထားပါ။'));
      return;
    }
    if (!upload.reason.trim()) {
      upload.setError(t('အကြောင်းပြချက် လိုအပ်ပါသည်။'));
      return;
    }

    submitInFlight.current = true;
    try {
      const result = await upload.uploadDocuments(caseFile.id);
      if (result.succeeded > 0) {
        onUploaded();
      }

      if (result.failed === 0 && result.succeeded > 0) {
        toast.success(
          t('Document များ မှတ်ပုံတင်ပြီး'),
          t('ရွေးချယ်ထားသော ဖိုင်အားလုံးကို အမှုဖိုင်နှင့် ချိတ်ဆက် မှတ်ပုံတင်ပြီး ဖြစ်ပါသည်။'),
        );
      } else if (result.failed > 0) {
        const message = t(
          '{p0} ဖိုင် အောင်မြင်ပြီး {p1} ဖိုင် မအောင်မြင်ပါ။ မအောင်မြင်သော ဖိုင်များကိုသာ ပြန်လုပ်နိုင်ပါသည်။',
          { p0: result.succeeded, p1: result.failed },
        );
        upload.setError(message);
        toast.error(COPY.actionFailedTitle, message);
      }
    } finally {
      submitInFlight.current = false;
    }
  }

  if (!open || !caseFile) {
    return null;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t('Document များ ထည့်သွင်းရန်')}
      wide
      footer={
        <>
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={upload.busy}
          >
            {COPY.close}
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={upload.busy || upload.pendingCount === 0 || !upload.reason.trim()}
          >
            {upload.busy ? <span className="spinner" aria-hidden="true" /> : null}
            {upload.failedCount > 0
              ? t('မအောင်မြင်သော ဖိုင်များ ပြန်လုပ်ရန်')
              : t('Document များ အပ်လုဒ်လုပ်ရန်')}
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <CaseFileDocumentUploadFields
          controller={upload}
          contextLabel={
            <>
              <strong>
                {generatedFileNumberLabel(
                  caseFile.file_number,
                  caseFile.file_reference,
                )}
              </strong>
              {' · '}
              {caseFile.file_name}
              {' · '}
              {classificationLabel(caseFile.classification)}
            </>
          }
        />
      </form>
    </Modal>
  );
}
