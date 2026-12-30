import { useEffect, useRef, useState, type FormEvent } from 'react';

import { Alert, Field, Modal } from '../ui';
import { useAction } from '../../hooks/useAction';
import { useDocumentOptions } from '../../hooks/useDocumentOptions';
import { saveBinaryFile, type ApiBlobResponse } from '../../lib/api';
import { classificationLabel } from '../../lib/step6';
import { COPY, t } from '../../lib/i18n';
import { displayOriginalFilename } from '../../lib/displayOriginalFilename';
import {
  formatFileSize,
  isPreviewableMime,
} from '../../lib/step6';
import { documentsApi } from '../../services/documentsApi';
import { submissionsApi } from '../../services/submissionsApi';
import {
  DOCUMENT_STATUSES,
  SECURITY_CLASSIFICATIONS,
  type DocumentRecord,
  type DocumentStatus,
  type SecurityClassification,
} from '../../types/documents';

function securityClassificationRank(value: SecurityClassification): number {
  if (value === 'unclassified' || value === 'public') return 0;
  return SECURITY_CLASSIFICATIONS.indexOf(value);
}

export const ACCEPTED_DOCUMENT_FILES = [
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.txt',
  '.jpg',
  '.jpeg',
  '.png',
  '.tiff',
].join(',');

const STATUS_LABELS: Record<DocumentStatus, string> = {
  active: t('အသက်ဝင်'),
  archived: t('မော်ကွန်းတင်'),
};

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function FormAlert({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div className="case-form-alert">
      <Alert variant="error" title={COPY.actionFailedTitle}>
        {error}
      </Alert>
    </div>
  );
}

function FormFooter({
  busy,
  onCancel,
  submitLabel,
}: {
  busy: boolean;
  onCancel: () => void;
  submitLabel: string;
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
      <button type="submit" className="button button-primary" disabled={busy}>
        {busy ? <span className="spinner" aria-hidden="true" /> : null}
        {submitLabel}
      </button>
    </>
  );
}

function FilePicker({
  file,
  onFile,
  inputRef,
  disabled = false,
}: {
  file: File | null;
  onFile: (file: File | null) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}) {
  return (
    <Field
      label={t('ဖိုင်ရွေးချယ်ရန်')}
      htmlFor="document-upload-file"
      required
      hint={t(
        'ခွင့်ပြုထားသော ဖိုင်အမျိုးအစားများနှင့် ဆာဗာသတ်မှတ်ထားသော အရွယ်အစား ကန့်သတ်ချက်ကို ဆာဗာမှ စစ်ဆေးပါသည်။',
      )}
    >
      <input
        ref={inputRef}
        id="document-upload-file"
        type="file"
        accept={ACCEPTED_DOCUMENT_FILES}
        disabled={disabled}
        onChange={(event) => onFile(event.target.files?.[0] ?? null)}
      />
      {file ? (
        <p className="field-hint">
          {file.name} · {formatFileSize(String(file.size))}
        </p>
      ) : null}
    </Field>
  );
}

function UploadProgress({ value }: { value: number }) {
  if (value <= 0) return null;
  return (
    <div className="document-upload-progress">
      <label htmlFor="document-upload-progress-bar">
        {t('အပ်လုဒ် လုပ်ငန်းစဉ်')} {value}%
      </label>
      <progress
        id="document-upload-progress-bar"
        value={value}
        max={100}
      />
    </div>
  );
}

const EMPTY_CREATE = {
  title: '',
  description: '',
  classification: 'internal' as SecurityClassification,
  case_file_id: '',
  incoming_letter_id: '',
  reason: '',
  notes: '',
};

export function CreateDocumentDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState(EMPTY_CREATE);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { busy, error, run } = useAction();
  const options = useDocumentOptions(open);

  useEffect(() => {
    if (open) {
      setForm(EMPTY_CREATE);
      setFile(null);
      setProgress(0);
      setValidationError(null);
    }
  }, [open]);

  function patch(key: keyof typeof EMPTY_CREATE, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function handleCaseFileChange(value: string) {
    setForm((current) => ({
      ...current,
      case_file_id: value,
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!file || !form.title.trim() || !form.case_file_id || !form.reason.trim()) {
      setValidationError(t('ဖိုင်၊ ခေါင်းစဉ်၊ အမှုဖိုင်နှင့် အကြောင်းပြချက် လိုအပ်ပါသည်။'));
      return;
    }

    const result = await run(
      () =>
        documentsApi.upload(
          {
            title: form.title.trim(),
            ...(optional(form.description)
              ? { description: optional(form.description) }
              : {}),
            classification: form.classification,
            case_file_id: Number(form.case_file_id),
            ...(form.incoming_letter_id
              ? { incoming_letter_id: Number(form.incoming_letter_id) }
              : {}),
            reason: form.reason.trim(),
            ...(optional(form.notes) ? { notes: optional(form.notes) } : {}),
          },
          file,
          setProgress,
        ),
      {
        title: t('Document နှင့် ဖိုင် အပ်လုဒ်ပြီး'),
        message: t('မူရင်းဖိုင်ကို လုံခြုံစွာ သိမ်းဆည်းပြီး Version 1 မှတ်တမ်း ဖန်တီးပြီး ဖြစ်ပါသည်။'),
      },
    );

    if (result) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      onCreated();
      onClose();
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Document အသစ် အပ်လုဒ်လုပ်ရန်')}
      wide
      footer={
        <FormFooter
          busy={busy}
          onCancel={onClose}
          submitLabel={t('အပ်လုဒ်လုပ်ပြီး မှတ်ပုံတင်ရန်')}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={options.error ?? validationError ?? error} />
        <Alert variant="info" title={t('မပြောင်းလဲနိုင်သော Version')}>
          {t(
            'အပ်လုဒ်လုပ်သော မူရင်းဖိုင်သည် Version 1 ဖြစ်လာပါသည်။ ဖိုင်အမည်နှင့် ဗားရှင်း မှတ်တမ်းအချက်အလက်များကို နောက်ပိုင်တွင် မပြောင်းလဲနိုင်ပါ။ အစားထိုးမှုတိုင်းအတွက် Version အသစ် ထည့်ပါ။',
          )}
        </Alert>
        <Field label={t('ခေါင်းစဉ်')} htmlFor="doc-create-title" required>
          <input
            id="doc-create-title"
            value={form.title}
            maxLength={255}
            onChange={(event) => patch('title', event.target.value)}
          />
        </Field>
        <Field label={COPY.classification} htmlFor="doc-create-classification" required>
          <select
            id="doc-create-classification"
            value={form.classification}
            onChange={(event) =>
              patch('classification', event.target.value as SecurityClassification)
            }
          >
            {SECURITY_CLASSIFICATIONS.map((value) => (
              <option key={value} value={value}>
                {classificationLabel(value)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('ဖော်ပြချက်')} htmlFor="doc-create-description">
          <textarea
            id="doc-create-description"
            value={form.description}
            maxLength={5000}
            onChange={(event) => patch('description', event.target.value)}
          />
        </Field>
        <Field
          label={t('အမှုဖိုင်')}
          htmlFor="doc-create-case-file"
          required
          hint={t('ဌာန၊ ဌာနခွဲနှင့် အမှုသည် ရွေးချယ်ထားသော အမှုဖိုင်မှ ဆာဗာက ဆုံးဖြတ်ပါသည်။')}
        >
          <select
            id="doc-create-case-file"
            value={form.case_file_id}
            disabled={options.loading}
            onChange={(event) => handleCaseFileChange(event.target.value)}
          >
            <option value="">{options.loading ? t('ရွေးချယ်စရာများ တင်နေသည်') : t('အမှုဖိုင် ရွေးပါ')}</option>
            {options.caseFiles.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('မူလ Incoming Letter')} htmlFor="doc-create-letter">
          <select
            id="doc-create-letter"
            value={form.incoming_letter_id}
            disabled={options.loading}
            onChange={(event) => patch('incoming_letter_id', event.target.value)}
          >
            <option value="">{t('မရှိပါ')}</option>
            {options.letters.map((letter) => (
              <option key={letter.id} value={letter.id}>
                {letter.label}
              </option>
            ))}
          </select>
        </Field>
        <FilePicker
          file={file}
          onFile={setFile}
          inputRef={fileInputRef}
          disabled={busy}
        />
        <UploadProgress value={progress} />
        <Field label={COPY.reason} htmlFor="doc-create-reason" required>
          <textarea
            id="doc-create-reason"
            value={form.reason}
            maxLength={500}
            onChange={(event) => patch('reason', event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="doc-create-notes">
          <textarea
            id="doc-create-notes"
            value={form.notes}
            maxLength={2000}
            onChange={(event) => patch('notes', event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function CreateDocumentClassificationRequestDialog({
  open,
  record,
  onClose,
  onCreated,
}: {
  open: boolean;
  record: DocumentRecord | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [requestedClassification, setRequestedClassification] =
    useState<SecurityClassification>('top_secret');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const availableClassifications = record
    ? SECURITY_CLASSIFICATIONS.filter(
        (value) =>
          securityClassificationRank(value) >
          securityClassificationRank(record.classification),
      )
    : [];

  useEffect(() => {
    if (open && record) {
      const available = SECURITY_CLASSIFICATIONS.filter(
        (value) =>
          securityClassificationRank(value) >
          securityClassificationRank(record.classification),
      );
      setRequestedClassification(
        available.includes('top_secret')
          ? 'top_secret'
          : available[available.length - 1] ?? 'top_secret',
      );
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open, record?.id, record?.classification]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!record || !reason.trim()) {
      setValidationError(t('Classification ပြောင်းလဲရန် အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။'));
      return;
    }
    if (!availableClassifications.includes(requestedClassification)) {
      setValidationError(t('လက်ရှိအဆင့်ထက် ပိုမြင့်သော Classification ကို ရွေးချယ်ပါ။'));
      return;
    }
    const result = await run(
      () => submissionsApi.createDocumentClassificationRequest({
        document_id: record.id,
        requested_classification: requestedClassification,
        reason: reason.trim(),
        ...(optional(notes) ? { notes: optional(notes) } : {}),
      }),
      {
        title: t('Classification တောင်းခံမှု တင်ပြီး'),
        message: t('စာရွက်စာတမ်း၏ လက်ရှိ Classification ကို မပြောင်းသေးပါ။ Assistant Secretary အတည်ပြုပြီးမှ ပြောင်းလဲပါမည်။'),
      },
    );
    if (result) {
      onCreated();
      onClose();
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={record ? t('Classification အဆင့်မြှင့်ရန် တင်ပြခြင်း — {p0}', { p0: record.document_number }) : t('Classification အဆင့်မြှင့်ရန်')}
      wide
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={t('အတည်ပြုရန် တင်ပြမည်')} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Alert variant="info" title={t('လက်ရှိ Classification')}>
          {record ? classificationLabel(record.classification) : COPY.none}
          {' · '}
          {t('တင်ပြပြီးသည်နှင့် Document ကို မပြောင်းပါ။ Assistant Secretary အတည်ပြုပြီးမှ Version အသစ်ဖြင့် အဆင့်မြှင့်ပါမည်။')}
        </Alert>
        <Field label={t('တောင်းခံသည့် Classification')} htmlFor="doc-classification-request-target" required>
          <select
            id="doc-classification-request-target"
            value={requestedClassification}
            onChange={(event) => setRequestedClassification(event.target.value as SecurityClassification)}
          >
            {availableClassifications.map((value) => (
              <option key={value} value={value}>{classificationLabel(value)}</option>
            ))}
          </select>
        </Field>
        <Field label={COPY.reason} htmlFor="doc-classification-request-reason" required>
          <textarea
            id="doc-classification-request-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="doc-classification-request-notes">
          <textarea
            id="doc-classification-request-notes"
            value={notes}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function CreateDocumentVersionDialog({
  open,
  record,
  onClose,
  onCreated,
}: {
  open: boolean;
  record: DocumentRecord | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [progress, setProgress] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setFile(null);
      setReason('');
      setNotes('');
      setProgress(0);
      setValidationError(null);
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!record || !file || !reason.trim()) {
      setValidationError(t('ဖိုင်နှင့် အကြောင်းပြချက် လိုအပ်ပါသည်။'));
      return;
    }

    const result = await run(
      () =>
        documentsApi.uploadVersion(
          record.id,
          {
            classification: record.classification,
            reason: reason.trim(),
            ...(optional(notes) ? { notes: optional(notes) } : {}),
          },
          file,
          setProgress,
        ),
      {
        title: t('Version အသစ် အပ်လုဒ်ပြီး'),
        message: t('မူရင်း Version ကို မထိခိုက်စေဘဲ Version အသစ် သိမ်းဆည်းပြီး ဖြစ်ပါသည်။'),
      },
    );

    if (result) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      onCreated();
      onClose();
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={record ? t('Version အသစ် ထည့်ရန် — {p0}', { p0: record.document_number }) : t('Version အသစ် ထည့်ရန်')}
      wide
      footer={
        <FormFooter
          busy={busy}
          onCancel={onClose}
          submitLabel={t('Version အသစ် အပ်လုဒ်ရန်')}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Alert variant="warning" title={t('မပြောင်းလဲနိုင်သော Version')}>
          {t('ရှိပြီးသား Version များကို မပြင်ဆင်ပါ။ ဤလုပ်ဆောင်ချက်သည် ဖိုင်အသစ်ဖြင့် Version အသစ်တစ်ခုသာ ထည့်ပါသည်။')}
        </Alert>
        <Alert variant="info" title={COPY.classification}>
          {t('Version အသစ်သည် လက်ရှိ Document Classification ကိုသာ ဆက်လက်အသုံးပြုပါမည်။ အဆင့်မြှင့်လိုပါက အတည်ပြုချက်တောင်းခံပါ။')}
          {' '}
          <strong>{record ? classificationLabel(record.classification) : COPY.none}</strong>
        </Alert>
        <FilePicker
          file={file}
          onFile={setFile}
          inputRef={fileInputRef}
          disabled={busy}
        />
        <UploadProgress value={progress} />
        <Field label={COPY.reason} htmlFor="doc-version-reason" required>
          <textarea
            id="doc-version-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="doc-version-notes">
          <textarea
            id="doc-version-notes"
            value={notes}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function UpdateDocumentDialog({
  open,
  record,
  onClose,
  onUpdated,
}: {
  open: boolean;
  record: DocumentRecord | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setTitle(record.title);
      setDescription(record.description ?? '');
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!record) return;
    if (!title.trim()) {
      setValidationError(t('ခေါင်းစဉ် လိုအပ်ပါသည်။'));
      return;
    }
    const result = await run(
      () =>
        documentsApi.update(record.id, {
          title: title.trim(),
          ...(optional(description)
            ? { description: optional(description) }
            : { description: '' }),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t('Document ပြင်ဆင်ပြီး') },
    );
    if (result) {
      onUpdated();
      onClose();
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={record ? t('Document ပြင်ဆင်ရန် — {p0}', { p0: record.document_number }) : t('Document ပြင်ဆင်ရန်')}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={COPY.save} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Field label={t('ခေါင်းစဉ်')} htmlFor="doc-edit-title" required>
          <input
            id="doc-edit-title"
            value={title}
            maxLength={255}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Alert variant="info" title={COPY.classification}>
          <strong>{record ? classificationLabel(record.classification) : COPY.none}</strong>
          <p>{t('Classification အဆင့်မြှင့်ခြင်းကို Officer သို့မဟုတ် Staff က တင်ပြပြီး သက်ဆိုင်ရာ Assistant Secretary က အတည်ပြုပြီးမှ ပြောင်းလဲပါမည်။')}</p>
        </Alert>
        <Field label={t('ဖော်ပြချက်')} htmlFor="doc-edit-description">
          <textarea
            id="doc-edit-description"
            value={description}
            maxLength={5000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field
          label={COPY.reason}
          htmlFor="doc-edit-reason"
          hint={t('အချက်အလက် ပြင်ဆင်ရသည့် အကြောင်းပြချက်ကို ထည့်နိုင်ပါသည်။')}
        >
          <textarea
            id="doc-edit-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="doc-edit-notes">
          <textarea
            id="doc-edit-notes"
            value={notes}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function RenameDocumentDialog({
  open,
  record,
  onClose,
  onRenamed,
}: {
  open: boolean;
  record: DocumentRecord | null;
  onClose: () => void;
  onRenamed: () => void;
}) {
  const [title, setTitle] = useState('');
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setTitle(record.title);
      setReason('');
      setValidationError(null);
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!record || !title.trim() || !reason.trim()) {
      setValidationError(t('ခေါင်းစဉ်နှင့် အကြောင်းပြချက် လိုအပ်ပါသည်။'));
      return;
    }
    const result = await run(
      () =>
        documentsApi.rename(record.id, {
          title: title.trim(),
          reason: reason.trim(),
        }),
      {
        title: t('ခေါင်းစဉ် ပြောင်းလဲပြီး'),
        message: t('မူရင်းဖိုင်အမည်နှင့် ဗားရှင်း မှတ်တမ်းတို့ မပြောင်းလဲပါ။'),
      },
    );
    if (result) {
      onRenamed();
      onClose();
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={record ? t('ခေါင်းစဉ် ပြောင်းလဲရန် — {p0}', { p0: record.document_number }) : t('ခေါင်းစဉ် ပြောင်းလဲရန်')}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={COPY.save} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Alert variant="info" title={t('မူရင်းဖိုင် မထိခိုက်ပါ')}>
          {t('ဤလုပ်ဆောင်ချက်သည် Document ခေါင်းစဉ်ကိုသာ ပြောင်းလဲပါသည်။ Version များ၏ မူရင်းဖိုင်အမည်နှင့် ဗားရှင်း မှတ်တမ်းများ ဆက်လက် တည်ရှိပါသည်။')}
        </Alert>
        <Field label={t('ခေါင်းစဉ်အသစ်')} htmlFor="doc-rename-title" required>
          <input
            id="doc-rename-title"
            value={title}
            maxLength={255}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label={COPY.reason} htmlFor="doc-rename-reason" required>
          <textarea
            id="doc-rename-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function ChangeDocumentStatusDialog({
  open,
  record,
  onClose,
  onChanged,
}: {
  open: boolean;
  record: DocumentRecord | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const targets = record
    ? DOCUMENT_STATUSES.filter((value) => value !== record.status)
    : [];
  const [status, setStatus] = useState<DocumentStatus | ''>('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (open && record) {
      const next = DOCUMENT_STATUSES.filter((value) => value !== record.status);
      setStatus(next[0] ?? '');
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!record) return;
    if (!status) {
      setValidationError(t('ပြောင်းလဲမည့် Status ကို ရွေးချယ်ပါ။'));
      return;
    }
    if (!reason.trim()) {
      setValidationError(t('Status ပြောင်းလဲရန် အကြောင်းပြချက် လိုအပ်ပါသည်။'));
      return;
    }
    const result = await run(
      () =>
        documentsApi.changeStatus(record.id, {
          status,
          reason: reason.trim(),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t('Document Status ပြောင်းလဲပြီး') },
    );
    if (result) {
      onChanged();
      onClose();
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={record ? t('Document Status ပြောင်းလဲရန် — {p0}', { p0: record.document_number }) : t('Status ပြောင်းလဲရန်')}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={t('Status ပြောင်းလဲရန်')} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Field label={COPY.status} htmlFor="doc-status-next" required>
          <select
            id="doc-status-next"
            value={status}
            onChange={(event) => setStatus(event.target.value as DocumentStatus | '')}
          >
            <option value="">{t('Status ရွေးချယ်ပါ')}</option>
            {targets.map((target) => (
              <option key={target} value={target}>
                {STATUS_LABELS[target]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={COPY.reason} htmlFor="doc-status-reason" required>
          <textarea
            id="doc-status-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="doc-status-notes">
          <textarea
            id="doc-status-notes"
            value={notes}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function DownloadDocumentDialog({
  open,
  record,
  versionId,
  onClose,
  onDownloaded,
}: {
  open: boolean;
  record: DocumentRecord | null;
  versionId?: number | null;
  onClose: () => void;
  onDownloaded: () => void;
}) {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (open) {
      setReason('');
      setValidationError(null);
    }
  }, [open, versionId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!record) return;
    if (reason.trim().length < 3) {
      setValidationError(t('Download အကြောင်းပြချက်သည် အနည်းဆုံး စာလုံး ၃ လုံး ရှိရပါမည်။'));
      return;
    }
    const result = await run(
      () =>
        versionId
          ? documentsApi.downloadVersionFile(record.id, versionId, reason.trim())
          : documentsApi.downloadFile(record.id, reason.trim()),
      {
        title: t('ဖိုင် Download ပြီး'),
        message: t('ခွင့်ပြုချက်စစ်ဆေးပြီး ဖိုင်ကို လုံခြုံစွာ ရယူပြီး ဖြစ်ပါသည်။'),
      },
    );
    if (result) {
      saveBinaryFile(result as ApiBlobResponse);
      onDownloaded();
      onClose();
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={t('ဖိုင် Download ရယူရန်')}
      footer={
        <FormFooter
          busy={busy}
          onCancel={onClose}
          submitLabel={t('ဖိုင် Download ရယူရန်')}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Alert variant="warning" title={t('စာရင်းစစ် မှတ်တမ်း')}>
          {t('Download တိုင်းကို အသုံးပြုသူ၊ အချိန်၊ Classification နှင့် အကြောင်းပြချက်တို့နှင့်အတူ မှတ်တမ်းတင်ပါသည်။')}
        </Alert>
        <Field
          label={COPY.reason}
          htmlFor="doc-download-reason"
          required
          hint={t('အနည်းဆုံး စာလုံး ၃ လုံး လိုအပ်ပါသည်။')}
        >
          <textarea
            id="doc-download-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

interface PreviewState {
  url: string | null;
  text: string | null;
  mimeType: string;
  filename: string;
}

export function PreviewDocumentDialog({
  open,
  record,
  versionId,
  onClose,
  onPreviewed,
}: {
  open: boolean;
  record: DocumentRecord | null;
  versionId?: number | null;
  onClose: () => void;
  onPreviewed: () => void;
}) {
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const pdfViewerRef = useRef<HTMLElement | null>(null);
  const [pdfFullscreen, setPdfFullscreen] = useState(false);
  const [pdfExpanded, setPdfExpanded] = useState(false);
  const { busy, error, run } = useAction();

  useEffect(() => {
    function handleFullscreenChange() {
      const isFullscreen = document.fullscreenElement === pdfViewerRef.current;
      setPdfFullscreen(isFullscreen);
      if (isFullscreen) setPdfExpanded(false);
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  async function togglePdfFullscreen() {
    const viewer = pdfViewerRef.current;
    if (!viewer) return;

    if (pdfExpanded) {
      setPdfExpanded(false);
      return;
    }

    if (document.fullscreenElement === viewer) {
      try {
        await document.exitFullscreen();
      } catch {
        setPdfExpanded(true);
      }
      return;
    }

    if (!document.fullscreenEnabled || typeof viewer.requestFullscreen !== 'function') {
      setPdfExpanded(true);
      return;
    }

    try {
      await viewer.requestFullscreen();
    } catch {
      // Some embedded browsers deny the Fullscreen API. Keep the document usable
      // with an in-page expanded view instead of leaving a dead control.
      setPdfExpanded(true);
    }
  }

  function clearPreview() {
    setPdfExpanded(false);
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreview(null);
  }

  useEffect(() => {
    if (open) {
      clearPreview();
      setReason('');
      setValidationError(null);
    }
    return () => {
      if (!open && previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [open, versionId]);

  useEffect(
    () => () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    },
    [],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) return;
    setValidationError(null);
    if (reason.length > 0 && reason.trim().length < 3) {
      setValidationError(t('အကြောင်းပြချက်ထည့်ပါက အနည်းဆုံး စာလုံး ၃ လုံး လိုအပ်ပါသည်။'));
      return;
    }

    const result = await run(() =>
      versionId
        ? documentsApi.previewVersionFile(record.id, versionId, reason.trim() || undefined)
        : documentsApi.previewFile(record.id, reason.trim() || undefined),
    );
    if (!result) return;

    clearPreview();
    if (result.mimeType === 'text/plain') {
      setPreview({
        url: null,
        text: await result.blob.text(),
        mimeType: result.mimeType,
        filename: result.filename,
      });
    } else {
      const url = URL.createObjectURL(result.blob);
      previewUrlRef.current = url;
      setPreview({
        url,
        text: null,
        mimeType: result.mimeType,
        filename: result.filename,
      });
    }
    onPreviewed();
  }

  const previewable = preview ? isPreviewableMime(preview.mimeType) : false;

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={record ? t('ဖိုင် Preview — {p0}', { p0: record.document_number }) : t('ဖိုင် Preview')}
      wide
      footer={<button type="button" className="button button-secondary" onClick={onClose}>{COPY.close}</button>}
    >
      {!preview ? (
        <form className="form-grid" onSubmit={handleSubmit}>
          <FormAlert error={validationError ?? error} />
          <Alert variant="info" title={t('ဖတ်ရှုခွင့် စာရင်းစစ်')}>
            {t('Preview ဝင်ရောက်မှုကို Download နှင့် သီးခြားစီ မှတ်တမ်းတင်ပါသည်။ အကြောင်းပြချက် ထည့်နိုင်ပါသည်။')}
          </Alert>
          <Field
            label={COPY.reason}
            htmlFor="doc-preview-reason"
            hint={t('ရွေးချယ်စရာ — ထည့်ပါက အနည်းဆုံး စာလုံး ၃ လုံး')}
          >
            <textarea
              id="doc-preview-reason"
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <div className="record-actions">
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t('Preview ဖွင့်ရန်')}
            </button>
          </div>
        </form>
      ) : (
        <div className="document-preview-pane">
          <p className="case-helper-text">
            {displayOriginalFilename(preview.filename)} · {preview.mimeType}
          </p>
          {!previewable ? (
            <Alert variant="warning" title={t('Inline Preview မရနိုင်ပါ')}>
              {t('ဤဖိုင်အမျိုးအစားကို inline preview မပြုလုပ်နိုင်ပါ။ Download ဖြင့် လုံခြုံစွာ ရယူပါ။')}
            </Alert>
          ) : null}
          {preview.mimeType === 'application/pdf' && preview.url ? (
            <section
              ref={pdfViewerRef}
              className={`pdf-viewer-shell${pdfExpanded ? ' is-expanded' : ''}`}
              aria-label={t('PDF ကြည့်ရှုရန်')}
            >
              <div className="pdf-viewer-toolbar">
                <div className="pdf-viewer-title">
                  <span className="badge badge-info">PDF</span>
                  <div>
                    <strong>{t('PDF ကြည့်ရှုရန်')}</strong>
                    <span>{displayOriginalFilename(preview.filename)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={() => void togglePdfFullscreen()}
                  aria-label={
                    (pdfFullscreen || pdfExpanded)
                      ? t('ပုံမှန်အရွယ်သို့ ပြန်ရန်')
                      : t('ဖန်သားပြင်အပြည့်ဖြင့် ကြည့်ရန်')
                  }
                >
                  {(pdfFullscreen || pdfExpanded)
                    ? t('ပုံမှန်အရွယ်သို့ ပြန်ရန်')
                    : t('ဖန်သားပြင်အပြည့်ဖြင့် ကြည့်ရန်')}
                </button>
                <a
                  className="button button-primary button-small pdf-viewer-open-link"
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('PDF ကို Browser အသစ်တွင် ဖွင့်ရန်')}
                >
                  {t('PDF ကို Browser အသစ်တွင် ဖွင့်ရန်')}
                </a>
              </div>
              <iframe
                className="document-preview-frame"
                src={preview.url}
                title={displayOriginalFilename(preview.filename)}
                aria-label={t('PDF စာရွက်စာတမ်း ဖတ်ရှုရန်')}
                allowFullScreen
              />
            </section>
          ) : null}
          {(preview.mimeType === 'image/jpeg' || preview.mimeType === 'image/png') &&
          preview.url ? (
            <img
              className="document-preview-image"
              src={preview.url}
              alt={displayOriginalFilename(preview.filename)}
            />
          ) : null}
          {preview.mimeType === 'text/plain' ? (
            <pre className="document-preview-text">{preview.text ?? ''}</pre>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
