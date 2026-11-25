import { t } from '../../lib/i18n';
import {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';

import {
  Alert,
  Field,
  Modal,
} from '../ui';
import { useAction } from '../../hooks/useAction';
import { usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import { COPY } from '../../lib/i18n';
import { formatRoleLabel } from '../../lib/navigation';
import {
  CASE_FILE_CATEGORY_LABELS,
  CASE_FILE_STATUS_LABELS,
  CASE_PRIORITY_LABELS,
  CASE_STATUS_LABELS,
  caseFileWorkflowTargets,
  caseStatusLabel,
  classificationLabel,
  caseTransitionHint,
  generatedFileNumberLabel,
  safeUserLabel,
  transitionTargets,
} from '../../lib/case-management';
import {
  caseFilesApi,
  caseTypesApi,
  casesApi,
} from '../../services/caseManagementApi';
import {
  SECURITY_CLASSIFICATIONS,
  type SecurityClassification,
} from '../../types/documents';
import type {
  CaseFileCategory,
  CaseFileRecord,
  CaseFileStatus,
  CasePriority,
  CaseRecord,
  CaseStatus,
  CaseTypeResponseDto,
} from '../../types/case-management';
import type { DirectoryUser } from '../../types/organization';

/* -------------------------------------------------------------------------- */
/* Shared helpers                                                             */
/* -------------------------------------------------------------------------- */

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function numeric(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
}

function directoryUserLabel(user: DirectoryUser): string {
  return `${user.fullName || user.username} (@${user.username} · ${formatRoleLabel(user.roleCode)})`;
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

function ReasonNotesFields({
  reason,
  notes,
  onReasonChange,
  onNotesChange,
  reasonHint,
}: {
  reason: string;
  notes: string;
  onReasonChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  reasonHint?: string;
}) {
  return (
    <>
      <Field
        label={COPY.reason}
        htmlFor="case-action-reason"
        required
        hint={reasonHint ?? t("အကြောင်းပြချက်ကို စာရင်းစစ် မှတ်တမ်းတွင် မှတ်သားပါသည်။")}
      >
        <textarea
          id="case-action-reason"
          value={reason}
          maxLength={500}
          onChange={(event) => onReasonChange(event.target.value)}
          placeholder={t("ပြောင်းလဲရသည့် အကြောင်းရင်းကို ရေးပါ")}
        />
      </Field>
      <Field
        label={COPY.notes}
        htmlFor="case-action-notes"
        hint={t("ရွေးချယ်စရာ — ပြန်လည်သုံးသပ်သူအတွက် အခြားအချက်အလက်")}
      >
        <textarea
          id="case-action-notes"
          value={notes}
          maxLength={2000}
          onChange={(event) => onNotesChange(event.target.value)}
          placeholder={t("ထပ်ဆင့် မှတ်ချက် (ရွေးချယ်စရာ)")}
        />
      </Field>
    </>
  );
}

function FormAlert({ children }: { children?: ReactNode }) {
  if (!children) {
    return null;
  }
  return (
    <div className="case-form-alert">
      <Alert variant="error" title={COPY.actionFailedTitle}>
        {children}
      </Alert>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Case forms                                                                 */
/* -------------------------------------------------------------------------- */

const EMPTY_CASE_FORM = {
  caseTypeId: '',
  classification: 'internal' as SecurityClassification,
  title: '',
  description: '',
  priority: 'medium' as CasePriority,
  departmentId: '',
  sectionId: '',
  assigneeId: '',
  dueDate: '',
  notes: '',
};

export function CreateCaseDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState(EMPTY_CASE_FORM);
  const [caseTypes, setCaseTypes] = useState<CaseTypeResponseDto[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();
  const lookups = usePhase4Lookups(open);

  useEffect(() => {
    if (open) {
      setForm(EMPTY_CASE_FORM);
      setValidationError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    caseTypesApi
      .list({ is_active: true, page: 1, limit: 100 }, controller.signal)
      .then((result) => setCaseTypes(result.data))
      .catch(() => setCaseTypes([]));
    return () => controller.abort();
  }, [open]);

  function patch(key: keyof typeof EMPTY_CASE_FORM, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    const caseTypeId = numeric(form.caseTypeId);
    if (!caseTypeId || !form.title.trim()) {
      setValidationError(t("အမှုအမျိုးအစားနှင့် ခေါင်းစဉ် ဖြည့်ရန် လိုအပ်ပါသည်။"));
      return;
    }

    const result = await run(
      () =>
        casesApi.create({
          case_type_id: caseTypeId,
          classification: form.classification,
          title: form.title.trim(),
          ...(optional(form.description) ? { description: optional(form.description) } : {}),
          priority: form.priority,
          ...(numeric(form.departmentId)
            ? { department_id: numeric(form.departmentId) }
            : {}),
          ...(numeric(form.sectionId)
            ? { section_id: numeric(form.sectionId) }
            : {}),
          ...(numeric(form.assigneeId)
            ? { assignee_id: numeric(form.assigneeId) }
            : {}),
          ...(form.dueDate ? { due_date: form.dueDate } : {}),
          ...(optional(form.notes) ? { notes: optional(form.notes) } : {}),
        }),
      { title: t("အမှု မှတ်ပုံတင်ပြီး"), message: t("အမှုအသစ်ကို စနစ်တွင် မှတ်ပုံတင်ပြီး ဖြစ်ပါသည်။") },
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
      title={t("အမှုအသစ် မှတ်ပုံတင်ရန်")}
      wide
      footer={
        <FormFooter
          busy={busy}
          onCancel={onClose}
          submitLabel={t("မှတ်ပုံတင်ရန်")}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{validationError ?? actionError}</FormAlert>
        <Alert variant="info" title={COPY.caseNumber}>
          {t("အမှုနံပါတ်ကို ဆာဗာမှ အမှုအမျိုးအစား၊ နှစ်နှင့် အစဉ်နံပါတ်တို့မှ အလိုအလျောက် ဖန်တီးပါသည်။")}
        </Alert>
        <Field label={COPY.caseType} htmlFor="case-create-type" required>
          <select
            id="case-create-type"
            value={form.caseTypeId}
            onChange={(event) => patch('caseTypeId', event.target.value)}
          >
            <option value="">{t("အမှုအမျိုးအစား ရွေးပါ")}</option>
            {caseTypes.map((caseType) => (
              <option key={caseType.id} value={caseType.id}>
                {caseType.code} — {caseType.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={COPY.classification} htmlFor="case-create-classification" required>
          <select
            id="case-create-classification"
            value={form.classification}
            onChange={(event) => patch('classification', event.target.value)}
          >
            {SECURITY_CLASSIFICATIONS.map((value) => (
              <option key={value} value={value}>{classificationLabel(value)}</option>
            ))}
          </select>
        </Field>
        <Field label={t("ခေါင်းစဉ်")} htmlFor="case-create-title" required>
          <input
            id="case-create-title"
            value={form.title}
            maxLength={255}
            onChange={(event) => patch('title', event.target.value)}
            placeholder={t("အမှု၏ အကျဉ်းခေါင်းစဉ်")}
          />
        </Field>
        <Field label={t("ဖော်ပြချက်")} htmlFor="case-create-description">
          <textarea
            id="case-create-description"
            value={form.description}
            maxLength={5000}
            onChange={(event) => patch('description', event.target.value)}
            placeholder={t("အမှု အကြောင်းအရာ အသေးစိတ်")}
          />
        </Field>
        <Field label={t("ဦးစားပေး")} htmlFor="case-create-priority">
          <select
            id="case-create-priority"
            value={form.priority}
            onChange={(event) => patch('priority', event.target.value)}
          >
            {Object.entries(CASE_PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={t('ဌာန')}
          htmlFor="case-create-department"
          hint={t('ခွင့်ပြုထားသော ဌာနအတွင်းသာ ဖြစ်ရပါမည်။')}
        >
          <select
            id="case-create-department"
            value={form.departmentId}
            disabled={lookups.loading}
            onChange={(event) => {
              patch('departmentId', event.target.value);
              patch('sectionId', '');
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
        <Field label={t('ဌာနခွဲ')} htmlFor="case-create-section">
          <select
            id="case-create-section"
            value={form.sectionId}
            disabled={lookups.loading}
            onChange={(event) => patch('sectionId', event.target.value)}
          >
            <option value="">{t('ဌာနခွဲ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.sections
              .filter(
                (section) =>
                  form.departmentId === '' ||
                  section.department_id === Number(form.departmentId),
              )
              .map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name} ({section.code})
                </option>
              ))}
          </select>
        </Field>
        <Field label={t('တာဝန်ခံ')} htmlFor="case-create-assignee">
          <select
            id="case-create-assignee"
            value={form.assigneeId}
            disabled={lookups.loading}
            onChange={(event) => patch('assigneeId', event.target.value)}
          >
            <option value="">{t('တာဝန်ခံ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {lookups.users
              .filter(
                (user) =>
                  form.departmentId === '' ||
                  user.departmentId === Number(form.departmentId),
              )
              .map((user) => (
                <option key={user.id} value={user.id}>
                  {directoryUserLabel(user)}
                </option>
              ))}
          </select>
        </Field>
        <Field label={t("သတ်မှတ်ရက် (UTC)")} htmlFor="case-create-due">
          <input
            id="case-create-due"
            type="date"
            value={form.dueDate}
            onChange={(event) => patch('dueDate', event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="case-create-notes">
          <textarea
            id="case-create-notes"
            value={form.notes}
            maxLength={2000}
            onChange={(event) => patch('notes', event.target.value)}
            placeholder={t("မှတ်တမ်းအတွက် ထပ်ဆင့်အချက်အလက်")}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function UpdateCaseDialog({
  open,
  record,
  onClose,
  onUpdated,
}: {
  open: boolean;
  record: CaseRecord | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<CasePriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const { busy, error: actionError, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setTitle(record.title);
      setDescription(record.description ?? '');
      setPriority(record.priority);
      setDueDate(record.due_date ?? '');
      setNotes('');
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) {
      return;
    }
    const result = await run(
      () =>
        casesApi.update(record.id, {
          title: title.trim(),
          ...(optional(description) ? { description: optional(description) } : {}),
          priority,
          ...(dueDate ? { due_date: dueDate } : {}),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t("အမှု အချက်အလက် ပြင်ဆင်ပြီး") },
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
      title={record ? t("အမှု {p0} ပြင်ဆင်ရန်", { p0: record.case_number }) : t("အမှု ပြင်ဆင်ရန်")}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={COPY.save} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{actionError}</FormAlert>
        <Field label={t("ခေါင်းစဉ်")} htmlFor="case-edit-title" required>
          <input
            id="case-edit-title"
            value={title}
            maxLength={255}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label={t("ဦးစားပေး")} htmlFor="case-edit-priority">
          <select
            id="case-edit-priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as CasePriority)}
          >
            {Object.entries(CASE_PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("ဖော်ပြချက်")} htmlFor="case-edit-description">
          <textarea
            id="case-edit-description"
            value={description}
            maxLength={5000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label={t("သတ်မှတ်ရက် (UTC)")} htmlFor="case-edit-due">
          <input
            id="case-edit-due"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="case-edit-notes">
          <textarea
            id="case-edit-notes"
            value={notes}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
            placeholder={t("ဤပြင်ဆင်မှုအတွက် မှတ်ချက်")}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function AssignCaseDialog({
  open,
  record,
  onClose,
  onChanged,
}: {
  open: boolean;
  record: CaseRecord | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [assigneeId, setAssigneeId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();
  const lookups = usePhase4Lookups(open);

  useEffect(() => {
    if (open && record) {
      setAssigneeId('');
      setDepartmentId(String(record.department_id ?? ''));
      setSectionId(record.section_id ? String(record.section_id) : '');
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    const assignee = numeric(assigneeId);
    if (!assignee || !reason.trim()) {
      setValidationError(t("တာဝန်ခံနှင့် အကြောင်းပြချက် လိုအပ်ပါသည်။"));
      return;
    }
    const result = await run(
      () =>
        casesApi.assign(record!.id, {
          assignee_id: assignee,
          ...(numeric(departmentId) ? { department_id: numeric(departmentId) } : {}),
          ...(numeric(sectionId) ? { section_id: numeric(sectionId) } : {}),
          reason: reason.trim(),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t("အမှု တာဝန်ခွဲဝေပြီး"), message: t("တာဝန်ခွဲဝေမှု မှတ်တမ်းတွင် မှတ်သားပြီး ဖြစ်ပါသည်။") },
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
      title={record ? t("အမှု {p0} တာဝန်ခွဲဝေရန်", { p0: record.case_number }) : t("တာဝန်ခွဲဝေရန်")}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={t("တာဝန်ခွဲဝေရန်")} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{validationError ?? actionError}</FormAlert>
        <Field label={t('တာဝန်ခံ')} htmlFor="case-assign-user" required>
          <select
            id="case-assign-user"
            value={assigneeId}
            disabled={lookups.loading}
            onChange={(event) => setAssigneeId(event.target.value)}
          >
            <option value="">{t('တာဝန်ခံ ရွေးပါ')}</option>
            {lookups.users
              .filter(
                (user) =>
                  departmentId === '' || user.departmentId === Number(departmentId),
              )
              .map((user) => (
                <option key={user.id} value={user.id}>
                  {directoryUserLabel(user)}
                </option>
              ))}
          </select>
        </Field>
        <Field label={t('ဌာန')} htmlFor="case-assign-department">
          <select
            id="case-assign-department"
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
        <Field label={t('ဌာနခွဲ')} htmlFor="case-assign-section">
          <select
            id="case-assign-section"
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
        <ReasonNotesFields
          reason={reason}
          notes={notes}
          onReasonChange={setReason}
          onNotesChange={setNotes}
        />
      </form>
    </Modal>
  );
}

export function UnassignCaseDialog({
  open,
  record,
  onClose,
  onChanged,
}: {
  open: boolean;
  record: CaseRecord | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();

  useEffect(() => {
    if (open) {
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) {
      setValidationError(t("တာဝန်ဖယ်ရှားရန် အကြောင်းပြချက် လိုအပ်ပါသည်။"));
      return;
    }
    const result = await run(
      () =>
        casesApi.unassign(record!.id, {
          reason: reason.trim(),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t("အမှု တာဝန်ဖယ်ရှားပြီး") },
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
      title={record ? t("အမှု {p0} တာဝန်ဖယ်ရှားရန်", { p0: record.case_number }) : t("တာဝန်ဖယ်ရှားရန်")}
      footer={
        <FormFooter
          busy={busy}
          onCancel={onClose}
          submitLabel={t("တာဝန်ဖယ်ရှားရန်")}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{validationError ?? actionError}</FormAlert>
        <Alert variant="warning" title={t("လက်ရှိ တာဝန်ခံ ဖယ်ရှားမည်")}>
          {record ? t('လက်ရှိတာဝန်ခံ — {p0}', { p0: safeUserLabel(record.assignee) }) : ''}
        </Alert>
        <ReasonNotesFields
          reason={reason}
          notes={notes}
          onReasonChange={setReason}
          onNotesChange={setNotes}
        />
      </form>
    </Modal>
  );
}

export function ChangeCaseStatusDialog({
  open,
  record,
  onClose,
  onChanged,
}: {
  open: boolean;
  record: CaseRecord | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const targets = record ? transitionTargets(record.status) : [];
  const [target, setTarget] = useState<CaseStatus | ''>('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();

  useEffect(() => {
    if (open) {
      setTarget(targets[0] ?? '');
      setReason('');
      setNotes('');
      setValidationError(null);
    }
    // targets are derived from record.status and are stable for this dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || !reason.trim()) {
      setValidationError(t("ပစ်မှတ်အခြေအနေနှင့် အကြောင်းပြချက် လိုအပ်ပါသည်။"));
      return;
    }
    const result = await run(
      () =>
        casesApi.changeStatus(record!.id, {
          status: target,
          reason: reason.trim(),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t("အမှု အခြေအနေ ပြောင်းလဲပြီး") },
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
      title={record ? t("အမှု {p0} အခြေအနေ ပြောင်းလဲရန်", { p0: record.case_number }) : t("အခြေအနေ ပြောင်းလဲရန်")}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={COPY.confirm} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{validationError ?? actionError}</FormAlert>
        {targets.length === 0 ? (
          <Alert variant="warning" title={t("နောက်ဆုံး အခြေအနေ")}>
            {t("ပယ်ဖျက်ပြီးသော အမှုသည် နောက်ထပ် အခြေအနေ ပြောင်းလဲ၍ မရပါ။")}</Alert>
        ) : null}
        {record ? (
          <Alert variant="info" title={t("လက်ရှိ အခြေအနေ")}>
            {caseStatusLabel(record.status)} {t("→ ခွင့်ပြုထားသော ပစ်မှတ်များကိုသာ ရွေးနိုင်ပါသည်။")}</Alert>
        ) : null}
        <Field label={t("ပစ်မှတ် အခြေအနေ")} htmlFor="case-status-target" required>
          <select
            id="case-status-target"
            value={target}
            onChange={(event) => setTarget(event.target.value as CaseStatus)}
            disabled={targets.length === 0}
          >
            <option value="">{t("ရွေးပါ")}</option>
            {targets.map((status) => (
              <option key={status} value={status}>
                {CASE_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </Field>
        <ReasonNotesFields
          reason={reason}
          notes={notes}
          onReasonChange={setReason}
          onNotesChange={setNotes}
          reasonHint={target ? caseTransitionHint(target) : undefined}
        />
      </form>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Case-file forms                                                            */
/* -------------------------------------------------------------------------- */

const EMPTY_FILE_FORM = {
  caseId: '',
  fileName: '',
  description: '',
  category: 'document' as CaseFileCategory,
  dueDate: '',
  classification: 'internal' as SecurityClassification,
  notes: '',
};

export function CreateCaseFileDialog({
  open,
  defaultCaseId,
  onClose,
  onCreated,
}: {
  open: boolean;
  defaultCaseId?: number | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState(EMPTY_FILE_FORM);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();
  const lookups = usePhase4Lookups(open);

  useEffect(() => {
    if (open) {
      setForm({
        ...EMPTY_FILE_FORM,
        caseId: defaultCaseId ? String(defaultCaseId) : '',
      });
      setValidationError(null);
    }
  }, [open, defaultCaseId]);

  function patch(key: keyof typeof EMPTY_FILE_FORM, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    const caseId = numeric(form.caseId);
    if (!caseId || !form.fileName.trim()) {
      setValidationError(t('အမှုနှင့် ဖိုင်အမည် လိုအပ်ပါသည်။'));
      return;
    }
    const result = await run(
      () =>
        caseFilesApi.create({
          case_id: caseId,
          file_name: form.fileName.trim(),
          ...(optional(form.description)
            ? { description: optional(form.description) }
            : {}),
          category: form.category,
          classification: form.classification,
          ...(form.dueDate ? { due_date: form.dueDate } : {}),
          ...(optional(form.notes) ? { notes: optional(form.notes) } : {}),
        }),
      { title: t("အမှုဖိုင် မှတ်ပုံတင်ပြီး"), message: t("ဖိုင် မှတ်တမ်းကို စနစ်တွင် ထည့်သွင်းပြီး ဖြစ်ပါသည်။") },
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
      title={t("အမှုဖိုင်အသစ် ထည့်သွင်းရန်")}
      wide
      footer={
        <FormFooter
          busy={busy}
          onCancel={onClose}
          submitLabel={t("ထည့်သွင်းရန်")}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{validationError ?? actionError}</FormAlert>
        <Field label={t('အမှု')} htmlFor="file-create-case" required>
          <select
            id="file-create-case"
            value={form.caseId}
            disabled={lookups.loading}
            onChange={(event) => patch('caseId', event.target.value)}
          >
            <option value="">{t('အမှု ရွေးပါ')}</option>
            {lookups.cases.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Alert variant="info" title={COPY.fileNumber}>
          {t("ဖိုင်နံပါတ်နှင့် အကိုးအကားကို ဆာဗာမှ အလိုအလျောက် ဖန်တီးပါသည်။ ဖိုင်အသစ်သည် draft အခြေအနေမှ စပါသည်။")}
        </Alert>
        <Field label={COPY.fileDueDate} htmlFor="file-create-due">
          <input
            id="file-create-due"
            type="date"
            value={form.dueDate}
            onChange={(event) => patch('dueDate', event.target.value)}
          />
        </Field>
        <Field label={COPY.classification} htmlFor="file-create-classification" required>
          <select
            id="file-create-classification"
            value={form.classification}
            onChange={(event) => patch('classification', event.target.value)}
          >
            {SECURITY_CLASSIFICATIONS.map((value) => (
              <option key={value} value={value}>{classificationLabel(value)}</option>
            ))}
          </select>
        </Field>
        <Field label={t("ဖိုင်အမည်")} htmlFor="file-create-name" required>
          <input
            id="file-create-name"
            value={form.fileName}
            maxLength={255}
            onChange={(event) => patch('fileName', event.target.value)}
          />
        </Field>
        <Field label={t("အမျိုးအစား")} htmlFor="file-create-category">
          <select
            id="file-create-category"
            value={form.category}
            onChange={(event) => patch('category', event.target.value)}
          >
            {Object.entries(CASE_FILE_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("ဖော်ပြချက်")} htmlFor="file-create-description">
          <textarea
            id="file-create-description"
            value={form.description}
            maxLength={5000}
            onChange={(event) => patch('description', event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="file-create-notes">
          <textarea
            id="file-create-notes"
            value={form.notes}
            maxLength={2000}
            onChange={(event) => patch('notes', event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function UpdateCaseFileDialog({
  open,
  record,
  onClose,
  onUpdated,
}: {
  open: boolean;
  record: CaseFileRecord | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [fileName, setFileName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<CaseFileCategory>('document');
  const [dueDate, setDueDate] = useState('');
  const [classification, setClassification] = useState<SecurityClassification>('internal');
  const [notes, setNotes] = useState('');
  const { busy, error: actionError, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setFileName(record.file_name);
      setDescription(record.description ?? '');
      setCategory(record.category);
      setDueDate(record.due_date ?? '');
      setClassification(record.classification);
      setNotes('');
    }
  }, [open, record]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record || !fileName.trim()) {
      return;
    }
    const result = await run(
      () =>
        caseFilesApi.update(record.id, {
          file_name: fileName.trim(),
          ...(optional(description) ? { description: optional(description) } : {}),
          category,
          classification,
          ...(dueDate ? { due_date: dueDate } : {}),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t("အမှုဖိုင် ပြင်ဆင်ပြီး") },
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
      title={record ? t("{p0} ပြင်ဆင်ရန်", { p0: generatedFileNumberLabel(record.file_number, record.file_reference) }) : t("အမှုဖိုင် ပြင်ဆင်ရန်")}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={COPY.save} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{actionError}</FormAlert>
        <Alert variant="warning" title={t("အသက်ဝင်သော ဖိုင်သာ ပြင်ဆင်နိုင်ပါသည်")}>
          {t("မော်ကွန်းတင်ပြီး ဖိုင်ကို ပြန်လည်အသက်ဝင်စေမှသာ ပြင်ဆင်နိုင်ပါသည်။")}</Alert>
        <Field label={t("ဖိုင်အမည်")} htmlFor="file-edit-name" required>
          <input
            id="file-edit-name"
            value={fileName}
            maxLength={255}
            onChange={(event) => setFileName(event.target.value)}
          />
        </Field>
        <Field label={t("အမျိုးအစား")} htmlFor="file-edit-category">
          <select
            id="file-edit-category"
            value={category}
            onChange={(event) => setCategory(event.target.value as CaseFileCategory)}
          >
            {Object.entries(CASE_FILE_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={COPY.fileDueDate} htmlFor="file-edit-due">
          <input
            id="file-edit-due"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </Field>
        <Field label={COPY.classification} htmlFor="file-edit-classification" required>
          <select
            id="file-edit-classification"
            value={classification}
            onChange={(event) => setClassification(event.target.value as SecurityClassification)}
          >
            {SECURITY_CLASSIFICATIONS.map((value) => (
              <option key={value} value={value}>{classificationLabel(value)}</option>
            ))}
          </select>
        </Field>
        <Field label={t("ဖော်ပြချက်")} htmlFor="file-edit-description">
          <textarea
            id="file-edit-description"
            value={description}
            maxLength={5000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="file-edit-notes">
          <textarea
            id="file-edit-notes"
            value={notes}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}

export function ChangeCaseFileStatusDialog({
  open,
  record,
  roleCode,
  onClose,
  onChanged,
}: {
  open: boolean;
  record: CaseFileRecord | null;
  roleCode: string | null | undefined;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [target, setTarget] = useState<CaseFileStatus>('draft');
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();

  useEffect(() => {
    if (open && record) {
      const targets = caseFileWorkflowTargets(record.status, roleCode);
      setTarget(targets[0] ?? 'draft');
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open, record, roleCode]);

  const targets = record
    ? caseFileWorkflowTargets(record.status, roleCode)
    : [];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!targets.includes(target)) {
      setValidationError(t("ရွေးချယ်ထားသော အခြေအနေသို့ ပြောင်းလဲ၍ မရပါ။"));
      return;
    }
    if (!reason.trim()) {
      setValidationError(t("ဖိုင် အခြေအနေ ပြောင်းလဲရန် အကြောင်းပြချက် လိုအပ်ပါသည်။"));
      return;
    }
    const result = await run(
      () =>
        caseFilesApi.changeStatus(record!.id, {
          status: target,
          reason: reason.trim(),
          ...(optional(notes) ? { notes: optional(notes) } : {}),
        }),
      { title: t("အမှုဖိုင် အခြေအနေ ပြောင်းလဲပြီး") },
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
      title={record ? t("{p0} အခြေအနေ ပြောင်းလဲရန်", { p0: generatedFileNumberLabel(record.file_number, record.file_reference) }) : t("အခြေအနေ ပြောင်းလဲရန်")}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={COPY.confirm} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{validationError ?? actionError}</FormAlert>
        <Alert variant="info" title={COPY.workflowStatus}>
          {t("ဆာဗာမှ အခြေအနေ ပြောင်းလဲမှုကို ထပ်မံစစ်ဆေးပါသည်။ ရွေးချယ်မှုများသည် လမ်းညွှန်ချက်သာ ဖြစ်ပါသည်။")}
        </Alert>
        <Field label={COPY.workflowStatus} htmlFor="file-status-target" required>
          <select
            id="file-status-target"
            value={target}
            onChange={(event) => setTarget(event.target.value as CaseFileStatus)}
          >
            {targets.map((status) => (
              <option key={status} value={status}>
                {CASE_FILE_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </Field>
        <ReasonNotesFields
          reason={reason}
          notes={notes}
          onReasonChange={setReason}
          onNotesChange={setNotes}
          reasonHint={t("မော်ကွန်းတင်ခြင်းနှင့် ပြန်လည်ရယူခြင်း နှစ်ခုလုံးကို မှတ်တမ်းတင်ပါသည်။")}
        />
      </form>
    </Modal>
  );
}
