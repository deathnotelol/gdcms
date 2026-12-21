import { useEffect, useState, type FormEvent } from 'react';

import { Alert, Field, Modal } from '../ui';
import { useAction } from '../../hooks/useAction';
import { phase4UserLabel, usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import { classificationLabel } from '../../lib/case-management';
import { COPY, t } from '../../lib/i18n';
import {
  isIncomingLetterMutable,
  letterStatusLabel,
  letterTransitionTargets,
  utcDateInputToIso,
} from '../../lib/step6';
import { incomingLettersApi } from '../../services/documentsApi';
import {
  SECURITY_CLASSIFICATIONS,
  type IncomingLetter,
  type IncomingLetterStatus,
  type SecurityClassification,
} from '../../types/documents';

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function numeric(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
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
  destructive = false,
}: {
  busy: boolean;
  onCancel: () => void;
  submitLabel: string;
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
        className={`button ${destructive ? 'button-danger' : 'button-primary'}`}
        disabled={busy}
      >
        {busy ? <span className="spinner" aria-hidden="true" /> : null}
        {submitLabel}
      </button>
    </>
  );
}

function ReasonNotes({
  reason,
  notes,
  onReasonChange,
  onNotesChange,
  reasonHint,
  reasonRequired = true,
}: {
  reason: string;
  notes: string;
  onReasonChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  reasonHint?: string;
  reasonRequired?: boolean;
}) {
  return (
    <>
      <Field
        label={COPY.reason}
        htmlFor="letter-reason"
        required={reasonRequired}
        hint={reasonHint ?? t('အကြောင်းပြချက်ကို စာရင်းစစ် မှတ်တမ်းတွင် မှတ်သားပါသည်။')}
      >
        <textarea
          id="letter-reason"
          value={reason}
          maxLength={500}
          onChange={(event) => onReasonChange(event.target.value)}
          placeholder={t('ပြောင်းလဲရသည့် အကြောင်းရင်းကို ရေးပါ')}
        />
      </Field>
      <Field
        label={COPY.notes}
        htmlFor="letter-notes"
        hint={t('ရွေးချယ်စရာ — ပြန်လည်သုံးသပ်သူအတွက် အခြားအချက်အလက်')}
      >
        <textarea
          id="letter-notes"
          value={notes}
          maxLength={2000}
          onChange={(event) => onNotesChange(event.target.value)}
          placeholder={t('ထပ်ဆင့် မှတ်ချက် (ရွေးချယ်စရာ)')}
        />
      </Field>
    </>
  );
}

const EMPTY_CREATE = {
  registry_number: '',
  reference_number: '',
  sender: '',
  subject: '',
  received_date: '',
  description: '',
  classification: 'internal' as SecurityClassification,
  department_id: '',
  section_id: '',
  case_id: '',
  assignee_id: '',
  notes: '',
};

export function CreateIncomingLetterDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState(EMPTY_CREATE);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const lookups = usePhase4Lookups(open);

  useEffect(() => {
    if (open) {
      setForm(EMPTY_CREATE);
      setValidationError(null);
    }
  }, [open]);

  function patch(key: keyof typeof EMPTY_CREATE, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (
      !form.registry_number.trim() ||
      !form.sender.trim() ||
      !form.subject.trim() ||
      !form.received_date
    ) {
      setValidationError(
        t('မှတ်ပုံတင်နံပါတ်၊ ပေးပို့သူ၊ အကြောင်းအရာနှင့် လက်ခံရက်စွဲ လိုအပ်ပါသည်။'),
      );
      return;
    }

    const result = await run(
      () =>
        incomingLettersApi.create({
          registry_number: form.registry_number.trim(),
          ...(optional(form.reference_number)
            ? { reference_number: optional(form.reference_number) }
            : {}),
          sender: form.sender.trim(),
          subject: form.subject.trim(),
          received_date: utcDateInputToIso(form.received_date),
          ...(optional(form.description)
            ? { description: optional(form.description) }
            : {}),
          classification: form.classification,
          ...(numeric(form.department_id)
            ? { department_id: numeric(form.department_id) }
            : {}),
          ...(numeric(form.section_id)
            ? { section_id: numeric(form.section_id) }
            : {}),
          ...(numeric(form.case_id) ? { case_id: numeric(form.case_id) } : {}),
          ...(numeric(form.assignee_id)
            ? { assignee_id: numeric(form.assignee_id) }
            : {}),
          ...(optional(form.notes) ? { notes: optional(form.notes) } : {}),
        }),
      {
        title: t('Incoming Letter မှတ်ပုံတင်ပြီး'),
        message: t('Incoming Letter အသစ်ကို စနစ်တွင် မှတ်ပုံတင်ပြီး ဖြစ်ပါသည်။'),
      },
    );

    if (result) {
      onCreated();
      onClose();
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Incoming Letter မှတ်ပုံတင်ရန်')}
      wide
      footer={
        <FormFooter
          busy={busy}
          onCancel={onClose}
          submitLabel={t('မှတ်ပုံတင်ရန်')}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Field label={t('မှတ်ပုံတင်နံပါတ်')} htmlFor="letter-create-registry" required>
          <input
            id="letter-create-registry"
            value={form.registry_number}
            maxLength={100}
            onChange={(event) => patch('registry_number', event.target.value)}
          />
        </Field>
        <Field label={t('ရည်ညွှန်းနံပါတ်')} htmlFor="letter-create-reference">
          <input
            id="letter-create-reference"
            value={form.reference_number}
            maxLength={100}
            onChange={(event) => patch('reference_number', event.target.value)}
          />
        </Field>
        <Field label={t('ပေးပို့သူ')} htmlFor="letter-create-sender" required>
          <input
            id="letter-create-sender"
            value={form.sender}
            maxLength={255}
            onChange={(event) => patch('sender', event.target.value)}
          />
        </Field>
        <Field label={t('အကြောင်းအရာ')} htmlFor="letter-create-subject" required>
          <input
            id="letter-create-subject"
            value={form.subject}
            maxLength={255}
            onChange={(event) => patch('subject', event.target.value)}
          />
        </Field>
        <Field label={t('လက်ခံရက်စွဲ (UTC)')} htmlFor="letter-create-received" required>
          <input
            id="letter-create-received"
            type="date"
            value={form.received_date}
            onChange={(event) => patch('received_date', event.target.value)}
          />
        </Field>
        <Field label={COPY.classification} htmlFor="letter-create-classification" required>
          <select
            id="letter-create-classification"
            value={form.classification}
            onChange={(event) => patch('classification', event.target.value)}
          >
            {SECURITY_CLASSIFICATIONS.map((classification) => (
              <option key={classification} value={classification}>
                {classificationLabel(classification)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('ဌာန')} htmlFor="letter-create-department">
          <select
            id="letter-create-department"
            value={form.department_id}
            disabled={lookups.loading}
            onChange={(event) => {
              patch('department_id', event.target.value);
              patch('section_id', '');
            }}
          >
            <option value="">{t('ဌာန ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name} ({department.code})
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('ဌာနခွဲ')} htmlFor="letter-create-section">
          <select
            id="letter-create-section"
            value={form.section_id}
            disabled={lookups.loading}
            onChange={(event) => patch('section_id', event.target.value)}
          >
            <option value="">{t('ဌာနခွဲ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.sections
              .filter(
                (section) =>
                  form.department_id === '' ||
                  section.department_id === Number(form.department_id),
              )
              .map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name} ({section.code})
                </option>
              ))}
          </select>
        </Field>
        <Field label={t('အမှု')} htmlFor="letter-create-case">
          <select
            id="letter-create-case"
            value={form.case_id}
            disabled={lookups.loading}
            onChange={(event) => patch('case_id', event.target.value)}
          >
            <option value="">{t('အမှု ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.cases.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('တာဝန်ခံ')} htmlFor="letter-create-assignee">
          <select
            id="letter-create-assignee"
            value={form.assignee_id}
            disabled={lookups.loading}
            onChange={(event) => patch('assignee_id', event.target.value)}
          >
            <option value="">{t('တာဝန်ခံ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.users
              .filter(
                (user) =>
                  form.department_id === '' ||
                  user.departmentId === Number(form.department_id),
              )
              .map((user) => (
                <option key={user.id} value={user.id}>
                  {phase4UserLabel(user)}
                </option>
              ))}
          </select>
        </Field>
        <Field label={t('ဖော်ပြချက်')} htmlFor="letter-create-description">
          <textarea id="letter-create-description" value={form.description} maxLength={5000} onChange={(e) => patch('description', e.target.value)} />
        </Field>
        <Field label={COPY.notes} htmlFor="letter-create-notes">
          <textarea id="letter-create-notes" value={form.notes} maxLength={2000} onChange={(e) => patch('notes', e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

export function UpdateIncomingLetterDialog({
  open,
  record,
  onClose,
  onUpdated,
}: {
  open: boolean;
  record: IncomingLetter | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [receivedDate, setReceivedDate] = useState('');
  const [description, setDescription] = useState('');
  const [classification, setClassification] = useState<SecurityClassification>('internal');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setSender(record.sender);
      setSubject(record.subject);
      setReceivedDate(record.received_at.slice(0, 10));
      setDescription(record.description ?? '');
      setClassification(record.classification);
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!record) return;
    if (!sender.trim() || !subject.trim() || !receivedDate) {
      setValidationError(t('ပေးပို့သူ၊ အကြောင်းအရာနှင့် လက်ခံရက်စွဲ လိုအပ်ပါသည်။'));
      return;
    }
    const classificationChanged = classification !== record.classification;
    if (classificationChanged && !reason.trim()) {
      setValidationError(t('Classification ပြောင်းလဲပါက အကြောင်းပြချက် လိုအပ်ပါသည်။'));
      return;
    }

    const result = await run(
      () =>
        incomingLettersApi.update(record.id, {
          sender: sender.trim(),
          subject: subject.trim(),
          received_date: utcDateInputToIso(receivedDate),
          ...(optional(description) ? { description: optional(description) } : { description: '' }),
          classification,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t('Incoming Letter ပြင်ဆင်ပြီး') },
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
      title={record ? t('Incoming Letter ပြင်ဆင်ရန် — {p0}', { p0: record.registry_number }) : t('Incoming Letter ပြင်ဆင်ရန်')}
      wide
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={COPY.save} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Field label={t('ပေးပို့သူ')} htmlFor="letter-edit-sender" required>
          <input id="letter-edit-sender" value={sender} maxLength={255} onChange={(e) => setSender(e.target.value)} />
        </Field>
        <Field label={t('အကြောင်းအရာ')} htmlFor="letter-edit-subject" required>
          <input id="letter-edit-subject" value={subject} maxLength={255} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label={t('လက်ခံရက်စွဲ (UTC)')} htmlFor="letter-edit-received" required>
          <input id="letter-edit-received" type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
        </Field>
        <Field label={COPY.classification} htmlFor="letter-edit-classification" required>
          <select id="letter-edit-classification" value={classification} onChange={(e) => setClassification(e.target.value as SecurityClassification)}>
            {SECURITY_CLASSIFICATIONS.map((value) => (
              <option key={value} value={value}>
                {classificationLabel(value)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('ဖော်ပြချက်')} htmlFor="letter-edit-description">
          <textarea id="letter-edit-description" value={description} maxLength={5000} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <ReasonNotes
          reason={reason}
          notes={notes}
          onReasonChange={setReason}
          onNotesChange={setNotes}
          reasonRequired={record ? classification !== record.classification : false}
          reasonHint={t('Classification ပြောင်းလဲပါက အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။')}
        />
      </form>
    </Modal>
  );
}

export function RouteIncomingLetterDialog({
  open,
  record,
  onClose,
  onChanged,
}: {
  open: boolean;
  record: IncomingLetter | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [departmentId, setDepartmentId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [caseId, setCaseId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const lookups = usePhase4Lookups(open);

  useEffect(() => {
    if (open && record) {
      setDepartmentId(record.department_id ? String(record.department_id) : '');
      setSectionId(record.section_id ? String(record.section_id) : '');
      setCaseId(record.case_id ? String(record.case_id) : '');
      setAssigneeId(record.assigned_to_id ? String(record.assigned_to_id) : '');
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!record) return;
    const targets = [departmentId, sectionId, caseId, assigneeId].some((v) => numeric(v));
    if (!targets) {
      setValidationError(t('လမ်းကြောင်း ပစ်မှတ်အနည်းဆုံး တစ်ခု လိုအပ်ပါသည်။'));
      return;
    }
    if (!reason.trim()) {
      setValidationError(t('လမ်းကြောင်းပြောင်း အကြောင်းပြချက် လိုအပ်ပါသည်။'));
      return;
    }

    const result = await run(
      () =>
        incomingLettersApi.route(record.id, {
          ...(numeric(departmentId) ? { department_id: numeric(departmentId) } : {}),
          ...(numeric(sectionId) ? { section_id: numeric(sectionId) } : {}),
          ...(numeric(caseId) ? { case_id: numeric(caseId) } : {}),
          ...(numeric(assigneeId) ? { assignee_id: numeric(assigneeId) } : {}),
          reason: reason.trim(),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t('Incoming Letter လမ်းကြောင်း ပြောင်းပြီး') },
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
      title={record ? t('Incoming Letter လမ်းကြောင်းပြောင်းရန် — {p0}', { p0: record.registry_number }) : t('လမ်းကြောင်းပြောင်းရန်')}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={t('လမ်းကြောင်းပြောင်းရန်')} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        <Alert variant="info" title={t('လမ်းကြောင်း စည်းမျဉ်း')}>
          {t('Department၊ Section၊ Case နှင့် တာဝန်ခံ အသုံးပြုသူ တည်ရှိမှု/နယ်နိမိတ်ကို ဆာဗာမှ အတည်ပြုပါသည်။')}
        </Alert>
        <Field label={t('ဌာန')} htmlFor="letter-route-department">
          <select
            id="letter-route-department"
            value={departmentId}
            disabled={lookups.loading}
            onChange={(event) => {
              setDepartmentId(event.target.value);
              setSectionId('');
            }}
          >
            <option value="">{t('ဌာန ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name} ({department.code})
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('ဌာနခွဲ')} htmlFor="letter-route-section">
          <select
            id="letter-route-section"
            value={sectionId}
            disabled={lookups.loading}
            onChange={(event) => setSectionId(event.target.value)}
          >
            <option value="">{t('ဌာနခွဲ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.sections
              .filter(
                (section) =>
                  departmentId === '' ||
                  section.department_id === Number(departmentId),
              )
              .map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name} ({section.code})
                </option>
              ))}
          </select>
        </Field>
        <Field label={t('အမှု')} htmlFor="letter-route-case">
          <select
            id="letter-route-case"
            value={caseId}
            disabled={lookups.loading}
            onChange={(event) => setCaseId(event.target.value)}
          >
            <option value="">{t('အမှု ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.cases.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('တာဝန်ခံ')} htmlFor="letter-route-assignee">
          <select
            id="letter-route-assignee"
            value={assigneeId}
            disabled={lookups.loading}
            onChange={(event) => setAssigneeId(event.target.value)}
          >
            <option value="">{t('တာဝန်ခံ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.users
              .filter(
                (user) =>
                  departmentId === '' ||
                  user.departmentId === Number(departmentId),
              )
              .map((user) => (
                <option key={user.id} value={user.id}>
                  {phase4UserLabel(user)}
                </option>
              ))}
          </select>
        </Field>
        <ReasonNotes reason={reason} notes={notes} onReasonChange={setReason} onNotesChange={setNotes} reasonHint={t('လမ်းကြောင်းပြောင်း အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။')} />
      </form>
    </Modal>
  );
}

export function ChangeIncomingLetterStatusDialog({
  open,
  record,
  onClose,
  onChanged,
}: {
  open: boolean;
  record: IncomingLetter | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const targets = record ? letterTransitionTargets(record.status) : [];
  const [status, setStatus] = useState<IncomingLetterStatus | ''>('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (open && record) {
      const next = letterTransitionTargets(record.status);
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
        incomingLettersApi.changeStatus(record.id, {
          status,
          reason: reason.trim(),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t('Incoming Letter Status ပြောင်းလဲပြီး') },
    );
    if (result) {
      onChanged();
      onClose();
    }
  }

  const mutable = isIncomingLetterMutable(record);

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={record ? t('Status ပြောင်းလဲရန် — {p0}', { p0: record.registry_number }) : t('Status ပြောင်းလဲရန်')}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={t('Status ပြောင်းလဲရန်')} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert error={validationError ?? error} />
        {!mutable ? (
          <Alert variant="warning" title={t('နောက်ဆုံး Status')}>
            {t('cancelled သည် နောက်ဆုံး Status ဖြစ်ပြီး နောက်ထပ် ပြောင်းလဲ၍ မရပါ။')}
          </Alert>
        ) : null}
        <Field label={COPY.status} htmlFor="letter-status-next" required>
          <select id="letter-status-next" value={status} onChange={(e) => setStatus(e.target.value as IncomingLetterStatus | '')} disabled={targets.length === 0}>
            <option value="">{t('အခြေအနေ ရွေးချယ်ပါ')}</option>
            {targets.map((target) => <option key={target} value={target}>{letterStatusLabel(target)}</option>)}
          </select>
        </Field>
        <ReasonNotes reason={reason} notes={notes} onReasonChange={setReason} onNotesChange={setNotes} reasonHint={t('Status ပြောင်းလဲရန် အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။')} />
      </form>
    </Modal>
  );
}
