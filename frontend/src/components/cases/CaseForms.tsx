import { t } from '../../lib/i18n';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';

import {
  Alert,
  Field,
  Modal,
  SearchableSelect,
  type SearchableSelectOption,
} from '../ui';
import {
  CaseFileDocumentUploadFields,
  useCaseFileDocumentUpload,
  type CaseFileUploadResult,
} from './CaseFileDocumentUploadDialog';
import { useAction } from '../../hooks/useAction';
import {
  useCaseCreationAuthority,
  useEligibleCaseAssignees,
} from '../../hooks/useCaseAssignmentEligibility';
import { usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { COPY } from '../../lib/i18n';
import { formatRoleLabel } from '../../lib/navigation';
import {
  CASE_FILE_STATUS_LABELS,
  CASE_PRIORITY_LABELS,
  CASE_STATUS_LABELS,
  canManageCaseTypes,
  canMutateCaseFileUnderCase,
  caseFileWorkflowTargets,
  caseStatusLabel,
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
import { caseLabel } from '../../lib/step6';
import type {
  CaseFileRecord,
  CaseCancellationRequest,
  CaseFileOperationalStatus,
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

function sectionDisplayName(section: { name: string; code: string }): string {
  return `${section.name} (${section.code})`;
}

function FormFooter({
  busy,
  submitDisabled = false,
  onCancel,
  submitLabel,
}: {
  busy: boolean;
  submitDisabled?: boolean;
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
      <button
        type="submit"
        className="button button-primary"
        disabled={busy || submitDisabled}
      >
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
  title: '',
  description: '',
  departmentId: '',
  sectionId: '',
  assigneeId: '',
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
  const [caseTypesLoading, setCaseTypesLoading] = useState(false);
  const [caseTypesError, setCaseTypesError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();
  const lookups = usePhase4Lookups(open);
  const { session } = useAuth();
  const roleCode = session?.user.roleCode ?? null;
  const isOfficer = roleCode === 'officer';
  const isStaff = roleCode === 'staff';
  const isAssistantSecretary = roleCode === 'assistant_secretary';
  const scopedRole = isOfficer || isStaff || isAssistantSecretary;
  const authority = useCaseCreationAuthority(open, roleCode);
  const canOpenCaseTypes = canManageCaseTypes(roleCode);

  const selectedDepartmentId = numeric(form.departmentId) ?? null;
  const selectedSectionId = numeric(form.sectionId) ?? null;
  const assigneeOptions = useEligibleCaseAssignees(
    open && !isStaff,
    selectedSectionId,
    selectedDepartmentId,
  );

  useEffect(() => {
    if (open) {
      setForm(EMPTY_CASE_FORM);
      setValidationError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || authority.loading) {
      return;
    }

    if (isOfficer || isStaff) {
      if (!authority.sectionId || !authority.departmentId) {
        return;
      }
      setForm((current) => {
        if (
          current.departmentId === String(authority.departmentId) &&
          current.sectionId === String(authority.sectionId)
        ) {
          return current;
        }
        return {
          ...current,
          departmentId: String(authority.departmentId),
          sectionId: String(authority.sectionId),
          assigneeId: '',
        };
      });
    } else if (isAssistantSecretary && authority.departmentId) {
      setForm((current) => {
        if (current.departmentId === String(authority.departmentId)) {
          return current;
        }
        return {
          ...current,
          departmentId: String(authority.departmentId),
          sectionId: '',
          assigneeId: '',
        };
      });
    }
  }, [
    open,
    authority.departmentId,
    authority.loading,
    authority.sectionId,
    isAssistantSecretary,
    isOfficer,
    isStaff,
  ]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    setCaseTypesLoading(true);
    setCaseTypesError(null);
    caseTypesApi
      .list({ is_active: true, page: 1, limit: 100 }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setCaseTypes(result.data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCaseTypes([]);
          setCaseTypesError(t('အမှုအမျိုးအစားများ မတင်နိုင်ပါ'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCaseTypesLoading(false);
        }
      });
    return () => controller.abort();
  }, [open]);

  function patch(key: keyof typeof EMPTY_CASE_FORM, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const caseTypeScopeDepartmentId =
    scopedRole
      ? authority.departmentId
      : selectedDepartmentId;
  const availableCaseTypes = caseTypes.filter(
    (caseType) =>
      !caseTypeScopeDepartmentId ||
      caseType.department_id === caseTypeScopeDepartmentId,
  );
  const caseTypeOptions: SearchableSelectOption[] = availableCaseTypes.map(
    (caseType) => ({
      value: String(caseType.id),
      label: `${caseType.code} — ${caseType.name}`,
      searchText: [caseType.code, caseType.name, String(caseType.id)].join(' '),
    }),
  );
  const authorityBlocked = authority.loading || Boolean(authority.error);
  const authorityDepartmentLabel =
    authority.section?.departmentLabel ??
    (() => {
      const department = lookups.departments.find(
        (candidate) => candidate.id === authority.departmentId,
      );
      if (department) {
        return `${department.name} (${department.code})`;
      }
      return authority.departmentId ? String(authority.departmentId) : '';
    })();
  const activeSections = lookups.sections.filter(
    (section) =>
      section.is_active &&
      (!authority.departmentId ||
        section.department_id === authority.departmentId),
  );
  const activeSectionIds = activeSections.map((section) => String(section.id));
  const assigneeReady = Boolean(selectedSectionId && selectedDepartmentId);
  const assigneeLookupBlocked =
    assigneeReady &&
    (assigneeOptions.loading || Boolean(assigneeOptions.error));
  const assigneeDisabled =
    authorityBlocked ||
    !assigneeReady ||
    assigneeLookupBlocked ||
    assigneeOptions.users.length === 0;

  const noActiveCaseTypes =
    !caseTypesLoading &&
    !caseTypesError &&
    !authorityBlocked &&
    caseTypeOptions.length === 0;

  useEffect(() => {
    if (
      !open ||
      !isAssistantSecretary ||
      authorityBlocked ||
      lookups.loading ||
      !form.sectionId
    ) {
      return;
    }

    if (!activeSectionIds.includes(form.sectionId)) {
      setForm((current) => ({ ...current, sectionId: '', assigneeId: '' }));
    }
  }, [
    activeSectionIds.join('|'),
    authorityBlocked,
    form.sectionId,
    isAssistantSecretary,
    lookups.loading,
    open,
  ]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    const caseTypeId = numeric(form.caseTypeId);
    if (!caseTypeId) {
      setValidationError(t("အမှုအမျိုးအစား ရွေးရန် လိုအပ်ပါသည်။"));
      return;
    }
    if (!form.title.trim()) {
      setValidationError(t("ခေါင်းစဉ် ဖြည့်ရန် လိုအပ်ပါသည်။"));
      return;
    }
    if (authorityBlocked) {
      setValidationError(
        authority.error ??
          t("အမှု မှတ်ပုံတင်ရန် အချက်အလက် မရနိုင်ပါ"),
      );
      return;
    }
    if (scopedRole && !authority.departmentId) {
      setValidationError(t("ခွင့်ပြုထားသော ဌာန အချက်အလက် မရနိုင်ပါ"));
      return;
    }
    if ((isOfficer || isStaff) && !authority.sectionId) {
      setValidationError(t("ခွင့်ပြုထားသော ဌာနခွဲ အချက်အလက် မရနိုင်ပါ"));
      return;
    }

    const departmentId = scopedRole ? authority.departmentId : numeric(form.departmentId);
    const sectionId = isOfficer || isStaff ? authority.sectionId : numeric(form.sectionId);
    // Staff-created Cases are automatically assigned to their creator by the server.
    const assigneeId = !isStaff && assigneeReady ? numeric(form.assigneeId) : undefined;

    const result = await run(
      () =>
        casesApi.create({
          case_type_id: caseTypeId,
          title: form.title.trim(),
          ...(optional(form.description) ? { description: optional(form.description) } : {}),
          ...(departmentId ? { department_id: departmentId } : {}),
          ...(sectionId ? { section_id: sectionId } : {}),
          ...(assigneeId ? { assignee_id: assigneeId } : {}),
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
          submitDisabled={authorityBlocked || assigneeLookupBlocked}
          onCancel={onClose}
          submitLabel={t("မှတ်ပုံတင်ရန်")}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{validationError ?? actionError}</FormAlert>
        {authority.error ? (
          <Alert
            variant="warning"
            density="compact"
            title={t("အမှု မှတ်ပုံတင်ရန် အချက်အလက် မရနိုင်ပါ")}
          >
            {authority.error}
          </Alert>
        ) : null}
        <Alert variant="info" title={COPY.caseNumber}>
          {t("အမှုနံပါတ်ကို ဆာဗာမှ အမှုအမျိုးအစား၊ နှစ်နှင့် အစဉ်နံပါတ်တို့မှ အလိုအလျောက် ဖန်တီးပါသည်။")}
        </Alert>
        <Field label={COPY.caseType} htmlFor="case-create-type" required>
          <SearchableSelect
            id="case-create-type"
            value={form.caseTypeId}
            onChange={(value) => {
              patch('caseTypeId', value);
              const selected = caseTypes.find(
                (caseType) => String(caseType.id) === value,
              );
              if (scopedRole) {
                // The actor's authoritative Department never follows the Case
                // Type. Clear Section-dependent state for Assistant
                // Secretaries; Officers keep their locked Section.
                patch('assigneeId', '');
                if (!isOfficer && !isStaff) {
                  patch('sectionId', '');
                }
              } else if (selected) {
                patch('departmentId', String(selected.department_id));
                patch('sectionId', '');
                patch('assigneeId', '');
              }
            }}
            options={caseTypeOptions}
            placeholder={t("အမှုအမျိုးအစား ရွေးပါ")}
            noOptionsLabel={t("အမှုအမျိုးအစား ရရှိနိုင်ခြင်း မရှိပါ")}
            disabled={caseTypesLoading || caseTypeOptions.length === 0}
            required
          />
        </Field>
        {caseTypesError ? (
          <Alert variant="warning" density="compact" title={t('အမှုအမျိုးအစားများ မတင်နိုင်ပါ')}>
            {caseTypesError}
          </Alert>
        ) : null}
        {noActiveCaseTypes ? (
          <Alert
            variant="warning"
            density="compact"
            title={t('အသက်ဝင်သော အမှုအမျိုးအစား မရှိပါ')}
          >
            {t('ဤဌာနအတွက် အသက်ဝင်သော အမှုအမျိုးအစား မရှိသေးပါ။')}
            {canOpenCaseTypes ? (
              <Link className="case-inline-link" to="/case-types">
                {t('အမှုအမျိုးအစား စီမံခန့်ခွဲမှုသို့ သွားရန်')}
              </Link>
            ) : null}
          </Alert>
        ) : null}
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
        <Field
          label={t('ဌာန')}
          htmlFor="case-create-department"
          hint={
            scopedRole
              ? t('ခွင့်ပြုထားသော ဌာနသို့ သတ်မှတ်ထားပါသည်။')
              : t('ခွင့်ပြုထားသော ဌာနအတွင်းသာ ဖြစ်ရပါမည်။')
          }
        >
          {scopedRole ? (
            <input
              id="case-create-department"
              value={authorityDepartmentLabel}
              readOnly
              aria-readonly="true"
            />
          ) : (
            <select
              id="case-create-department"
              value={form.departmentId}
              disabled={lookups.loading}
              onChange={(event) => {
                patch('departmentId', event.target.value);
                patch('sectionId', '');
                patch('caseTypeId', '');
                patch('assigneeId', '');
              }}
            >
              <option value="">{t('ဌာန ရွေးပါ (ရွေးချယ်စရာ)')}</option>
              {lookups.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name} ({department.code})
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field
          label={t('ဌာနခွဲ')}
          htmlFor="case-create-section"
          hint={
            isOfficer || isStaff
              ? t('ခွင့်ပြုထားသော ဌာနခွဲသို့ သတ်မှတ်ထားပါသည်။')
              : undefined
          }
        >
          {isOfficer || isStaff ? (
            <input
              id="case-create-section"
              value={authority.section ? sectionDisplayName(authority.section) : ''}
              readOnly
              aria-readonly="true"
            />
          ) : (
            <select
              id="case-create-section"
              value={form.sectionId}
              disabled={
                authorityBlocked ||
                lookups.loading ||
                !authority.departmentId ||
                activeSections.length === 0
              }
              onChange={(event) => {
                patch('sectionId', event.target.value);
                patch('assigneeId', '');
              }}
            >
              <option value="">{t('ဌာနခွဲ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
              {activeSections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name} ({section.code})
                </option>
              ))}
            </select>
          )}
        </Field>
        {!isStaff ? <Field
          label={t('တာဝန်ခံ')}
          htmlFor="case-create-assignee"
          hint={
            !assigneeReady
              ? t('ဌာနခွဲကို ရွေးပြီးနောက် တာဝန်ခံကို ရွေးနိုင်ပါသည်။')
              : assigneeOptions.loading
                ? t('တာဝန်ခံ ရရှိနိုင်သူများ တင်နေသည်…')
                : assigneeOptions.users.length === 0
                  ? t('ဤဌာနခွဲအတွက် အသက်ဝင်သော Staff မရှိပါ')
                  : undefined
          }
        >
          <select
            id="case-create-assignee"
            value={form.assigneeId}
            disabled={assigneeDisabled}
            onChange={(event) => patch('assigneeId', event.target.value)}
          >
            <option value="">{t('တာဝန်ခံ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
            {assigneeOptions.users.map((user) => (
              <option key={user.id} value={user.id}>
                {directoryUserLabel(user)}
              </option>
            ))}
          </select>
        </Field> : null}
        {assigneeOptions.error ? (
          <Alert
            variant="warning"
            density="compact"
            title={t('တာဝန်ခံ စာရင်း မတင်နိုင်ပါ')}
          >
            {assigneeOptions.error}
          </Alert>
        ) : null}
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
  const [notes, setNotes] = useState('');
  const [caseTypeId, setCaseTypeId] = useState('');
  const [caseTypes, setCaseTypes] = useState<CaseTypeResponseDto[]>([]);
  const [caseTypesLoading, setCaseTypesLoading] = useState(false);
  const [caseTypesError, setCaseTypesError] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setTitle(record.title);
      setDescription(record.description ?? '');
      setNotes('');
      setCaseTypeId(record.case_type_id ? String(record.case_type_id) : '');
    }
  }, [open, record]);

  useEffect(() => {
    if (!open || !record) return;
    const controller = new AbortController();
    setCaseTypesLoading(true);
    setCaseTypesError(null);
    caseTypesApi
      .list({ is_active: true, page: 1, limit: 100 }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setCaseTypes(result.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCaseTypes([]);
          setCaseTypesError(t('အမှုအမျိုးအစားများ မတင်နိုင်ပါ'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCaseTypesLoading(false);
      });
    return () => controller.abort();
  }, [open, record?.id]);

  const availableCaseTypes = caseTypes.filter(
    (item) => item.department_id === record?.department_id,
  );
  const caseTypeOptions: SearchableSelectOption[] = availableCaseTypes.map(
    (item) => ({
      value: String(item.id),
      label: `${item.code} — ${item.name}`,
      searchText: [item.code, item.name].join(' '),
    }),
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) return;
    const selectedCaseTypeId = numeric(caseTypeId);
    if (!selectedCaseTypeId) {
      return;
    }
    const result = await run(
      () =>
        casesApi.update(record.id, {
          case_type_id: selectedCaseTypeId,
          title: title.trim(),
          ...(optional(description) ? { description: optional(description) } : {}),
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
      footer={<FormFooter busy={busy} submitDisabled={caseTypesLoading || !caseTypeId} onCancel={onClose} submitLabel={COPY.save} />}
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{actionError}</FormAlert>
        {caseTypesError ? <Alert variant="warning" density="compact" title={t('အမှုအမျိုးအစားများ မတင်နိုင်ပါ')}>{caseTypesError}</Alert> : null}
        <Field label={COPY.caseType} htmlFor="case-edit-type" required>
          <SearchableSelect
            id="case-edit-type"
            value={caseTypeId}
            onChange={setCaseTypeId}
            options={caseTypeOptions}
            placeholder={t("အမှုအမျိုးအစား ရွေးပါ")}
            noOptionsLabel={t("အမှုအမျိုးအစား ရရှိနိုင်ခြင်း မရှိပါ")}
            disabled={caseTypesLoading || caseTypeOptions.length === 0}
            required
          />
        </Field>
        <Field label={t("ခေါင်းစဉ်")} htmlFor="case-edit-title" required>
          <input
            id="case-edit-title"
            value={title}
            maxLength={255}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label={t("ဖော်ပြချက်")} htmlFor="case-edit-description">
          <textarea
            id="case-edit-description"
            value={description}
            maxLength={5000}
            onChange={(event) => setDescription(event.target.value)}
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
  const { session } = useAuth();
  const roleCode = session?.user.roleCode ?? null;
  const isOfficer = roleCode === 'officer';
  const isAssistantSecretary = roleCode === 'assistant_secretary';
  const scopedRole = isOfficer || isAssistantSecretary;
  const authority = useCaseCreationAuthority(open, roleCode);

  const selectedDepartmentId = numeric(departmentId) ?? null;
  const selectedSectionId = numeric(sectionId) ?? null;
  const assigneeOptions = useEligibleCaseAssignees(
    open,
    selectedSectionId,
    selectedDepartmentId,
  );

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

  useEffect(() => {
    if (!open || authority.loading) {
      return;
    }

    if (isOfficer) {
      if (!authority.departmentId || !authority.sectionId) {
        return;
      }
      setDepartmentId(String(authority.departmentId));
      setSectionId(String(authority.sectionId));
      setAssigneeId('');
    } else if (isAssistantSecretary && authority.departmentId) {
      setDepartmentId(String(authority.departmentId));
      setSectionId(record?.section_id ? String(record.section_id) : '');
      setAssigneeId('');
    }
  }, [
    authority.departmentId,
    authority.loading,
    authority.sectionId,
    isAssistantSecretary,
    isOfficer,
    open,
    record?.id,
    record?.section_id,
  ]);

  const authorityBlocked = authority.loading || Boolean(authority.error);
  const authorityDepartmentLabel =
    authority.section?.departmentLabel ??
    (() => {
      const department = lookups.departments.find(
        (candidate) => candidate.id === authority.departmentId,
      );
      if (department) {
        return `${department.name} (${department.code})`;
      }
      return authority.departmentId ? String(authority.departmentId) : '';
    })();
  const activeSections = lookups.sections.filter(
    (section) =>
      section.is_active &&
      (!authority.departmentId ||
        section.department_id === authority.departmentId),
  );
  const activeSectionIds = activeSections.map((section) => String(section.id));
  const assigneeReady = Boolean(selectedSectionId && selectedDepartmentId);
  const assigneeLookupBlocked =
    assigneeReady &&
    (assigneeOptions.loading || Boolean(assigneeOptions.error));
  const assigneeDisabled =
    authorityBlocked ||
    !assigneeReady ||
    assigneeLookupBlocked ||
    assigneeOptions.users.length === 0;

  useEffect(() => {
    if (
      !open ||
      !scopedRole ||
      authorityBlocked ||
      lookups.loading ||
      !sectionId ||
      isOfficer ||
      activeSectionIds.includes(sectionId)
    ) {
      return;
    }

    setSectionId('');
    setAssigneeId('');
  }, [
    activeSectionIds.join('|'),
    authorityBlocked,
    isOfficer,
    lookups.loading,
    open,
    scopedRole,
    sectionId,
  ]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    const assignee = numeric(assigneeId);
    if (!assignee || !reason.trim()) {
      setValidationError(t("တာဝန်ခံနှင့် အကြောင်းပြချက် လိုအပ်ပါသည်။"));
      return;
    }
    if (authorityBlocked) {
      setValidationError(
        authority.error ??
          t("အမှု တာဝန်ခွဲဝေရန် အချက်အလက် မရနိုင်ပါ"),
      );
      return;
    }
    if (scopedRole && !authority.departmentId) {
      setValidationError(t("ခွင့်ပြုထားသော ဌာန အချက်အလက် မရနိုင်ပါ"));
      return;
    }

    const effectiveDepartmentId = scopedRole
      ? authority.departmentId
      : selectedDepartmentId;
    const effectiveSectionId = isOfficer
      ? authority.sectionId
      : selectedSectionId;

    if (!effectiveSectionId) {
      setValidationError(
        t('ဌာနခွဲကို ရွေးပြီးနောက် တာဝန်ခံကို ရွေးနိုင်ပါသည်။'),
      );
      return;
    }

    const result = await run(
      () =>
        casesApi.assign(record!.id, {
          assignee_id: assignee,
          ...(effectiveDepartmentId
            ? { department_id: effectiveDepartmentId }
            : {}),
          ...(effectiveSectionId ? { section_id: effectiveSectionId } : {}),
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
      footer={
        <FormFooter
          busy={busy}
          submitDisabled={authorityBlocked || assigneeLookupBlocked}
          onCancel={onClose}
          submitLabel={t("တာဝန်ခွဲဝေရန်")}
        />
      }
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <FormAlert>{validationError ?? actionError}</FormAlert>
        {authority.error ? (
          <Alert
            variant="warning"
            density="compact"
            title={t("အမှု တာဝန်ခွဲဝေရန် အချက်အလက် မရနိုင်ပါ")}
          >
            {authority.error}
          </Alert>
        ) : null}
        <Field
          label={t('တာဝန်ခံ')}
          htmlFor="case-assign-user"
          required
          hint={
            !assigneeReady
              ? t('ဌာနခွဲကို ရွေးပြီးနောက် တာဝန်ခံကို ရွေးနိုင်ပါသည်။')
              : assigneeOptions.loading
                ? t('တာဝန်ခံ ရရှိနိုင်သူများ တင်နေသည်…')
                : assigneeOptions.users.length === 0
                  ? t('ဤဌာနခွဲအတွက် အသက်ဝင်သော Staff မရှိပါ')
                  : undefined
          }
        >
          <select
            id="case-assign-user"
            value={assigneeId}
            disabled={assigneeDisabled}
            onChange={(event) => setAssigneeId(event.target.value)}
          >
            <option value="">{t('တာဝန်ခံ ရွေးပါ')}</option>
            {assigneeOptions.users.map((user) => (
              <option key={user.id} value={user.id}>
                {directoryUserLabel(user)}
              </option>
            ))}
          </select>
        </Field>
        {assigneeOptions.error ? (
          <Alert
            variant="warning"
            density="compact"
            title={t('တာဝန်ခံ စာရင်း မတင်နိုင်ပါ')}
          >
            {assigneeOptions.error}
          </Alert>
        ) : null}
        <Field
          label={t('ဌာန')}
          htmlFor="case-assign-department"
          hint={
            scopedRole
              ? t('ခွင့်ပြုထားသော ဌာနသို့ သတ်မှတ်ထားပါသည်။')
              : t('ခွင့်ပြုထားသော ဌာနအတွင်းသာ ဖြစ်ရပါမည်။')
          }
        >
          {scopedRole ? (
            <input
              id="case-assign-department"
              value={authorityDepartmentLabel}
              readOnly
              aria-readonly="true"
            />
          ) : (
            <select
              id="case-assign-department"
              value={departmentId}
              disabled={lookups.loading}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setSectionId('');
                setAssigneeId('');
              }}
            >
              <option value="">{t('ဌာန ရွေးပါ (ရွေးချယ်စရာ)')}</option>
              {lookups.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name} ({department.code})
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field
          label={t('ဌာနခွဲ')}
          htmlFor="case-assign-section"
          hint={
            isOfficer
              ? t('ခွင့်ပြုထားသော ဌာနခွဲသို့ သတ်မှတ်ထားပါသည်။')
              : undefined
          }
        >
          {isOfficer ? (
            <input
              id="case-assign-section"
              value={authority.section ? sectionDisplayName(authority.section) : ''}
              readOnly
              aria-readonly="true"
            />
          ) : (
            <select
              id="case-assign-section"
              value={sectionId}
              disabled={
                authorityBlocked ||
                lookups.loading ||
                (scopedRole && (!authority.departmentId || activeSections.length === 0))
              }
              onChange={(event) => {
                setSectionId(event.target.value);
                setAssigneeId('');
              }}
            >
              <option value="">{t('ဌာနခွဲ ရွေးပါ (ရွေးချယ်စရာ)')}</option>
              {(scopedRole
                ? activeSections
                : lookups.sections.filter(
                    (section) =>
                      departmentId === '' ||
                      section.department_id === Number(departmentId),
                  )
              ).map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name} ({section.code})
                </option>
              ))}
            </select>
          )}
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
  allowCancellation = false,
}: {
  open: boolean;
  record: CaseRecord | null;
  onClose: () => void;
  onChanged: () => void;
  allowCancellation?: boolean;
}) {
  const targets = record ? transitionTargets(record.status, allowCancellation) : [];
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
      { title: target === 'cancelled' ? t('အမှုကို ပယ်ဖျက်ပြီး') : t("အမှု အခြေအနေ ပြောင်းလဲပြီး") },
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
      title={record ? (target === 'cancelled' ? t('အမှု {p0} ပယ်ဖျက်ရန်', { p0: record.case_number }) : t("အမှု {p0} အခြေအနေ ပြောင်းလဲရန်", { p0: record.case_number })) : t("အခြေအနေ ပြောင်းလဲရန်")}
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

export function RequestCaseCancellationDialog({
  open, record, onClose, onChanged,
}: {
  open: boolean;
  record: CaseRecord | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  useEffect(() => { if (open) setReason(''); }, [open, record]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record || !reason.trim()) return;
    const result = await run(
      () => casesApi.requestCancellation(record.id, reason.trim()),
      { title: t('Cancel Request တင်ပြီးပါပြီ') },
    );
    if (result) { onChanged(); onClose(); }
  }
  return (
    <Modal open={open && Boolean(record)} onClose={onClose}
      title={record ? t('အမှု {p0} ပယ်ဖျက်ရန် တောင်းဆိုခြင်း', { p0: record.case_number }) : t('Cancel Request')}
      footer={<FormFooter busy={busy} onCancel={onClose} submitLabel={t('တောင်းဆိုရန်')} />}>
      <form className="form-grid" onSubmit={submit}>
        <FormAlert>{error}</FormAlert>
        <Alert variant="info" title={t('Officer အတည်ပြုချက် လိုအပ်ပါသည်')}>
          {t('Officer က အတည်ပြုမှသာ အမှုကို ပယ်ဖျက်မည်ဖြစ်ပြီး ဆုံးဖြတ်ချက်မချမချင်း လက်ရှိအခြေအနေ မပြောင်းပါ။')}
        </Alert>
        <Field label={COPY.reason} htmlFor="case-cancellation-reason" required>
          <textarea id="case-cancellation-reason" value={reason} maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t('ပယ်ဖျက်လိုသည့် အကြောင်းပြချက်ကို ရေးပါ')} />
        </Field>
      </form>
    </Modal>
  );
}

export function ReviewCaseCancellationRequestsDialog({
  open, onClose, onChanged,
}: {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [requests, setRequests] = useState<CaseCancellationRequest[]>([]);
  const [reasonById, setReasonById] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true); setError(null);
    casesApi.cancellationRequests(controller.signal)
      .then(setRequests)
      .catch(() => { if (!controller.signal.aborted) setError(t('Cancel Request စာရင်း မရနိုင်ပါ')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open]);
  async function decide(item: CaseCancellationRequest, decision: 'approved' | 'rejected') {
    const reason = reasonById[item.id]?.trim();
    if (!reason) { setError(t('ဆုံးဖြတ်ချက်အကြောင်းပြချက် ဖြည့်ပါ')); return; }
    const result = await run(
      () => casesApi.reviewCancellationRequest(item.id, decision, reason),
      { title: decision === 'approved' ? t('Cancel Request အတည်ပြုပြီး') : t('Cancel Request ပယ်ချပြီး') },
    );
    if (result) {
      setRequests((current) => current.filter((entry) => entry.id !== item.id));
      onChanged();
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('Case ပယ်ဖျက်ရန် တောင်းဆိုချက်များ — အတည်ပြု / ပယ်ချ')}
      footer={<button type="button" className="button button-secondary" onClick={onClose}>{t('ပိတ်ရန်')}</button>}>
      <div className="form-grid">
        {error ? <FormAlert>{error}</FormAlert> : null}
        {loading ? <p>{t('တင်နေသည်…')}</p> : null}
        {!loading && requests.length === 0 ? <Alert variant="info" title={t('Pending Request မရှိပါ')}>{t('စောင့်ဆိုင်းနေသော Cancel Request မရှိပါ။')}</Alert> : null}
        {requests.map((item) => (
          <section key={item.id} className="case-cancellation-request">
            <strong>{item.case_number || t('အမှု')} — {item.case_title || ''}</strong>
            <p>{item.reason}</p>
            <Field label={t('ဆုံးဖြတ်ချက်အကြောင်းပြချက်')} htmlFor={`cancel-decision-${item.id}`} required>
              <textarea id={`cancel-decision-${item.id}`} value={reasonById[item.id] ?? ''}
                maxLength={500} onChange={(event) => setReasonById((current) => ({ ...current, [item.id]: event.target.value }))} />
            </Field>
            <div className="form-actions">
              <button type="button" className="button button-secondary" disabled={busy}
                onClick={() => decide(item, 'rejected')}>{t('ပယ်ချရန်')}</button>
              <button type="button" className="button button-primary" disabled={busy}
                onClick={() => decide(item, 'approved')}>{t('အတည်ပြု၍ Cancel လုပ်ရန်')}</button>
            </div>
          </section>
        ))}
      </div>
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
  priority: 'medium' as CasePriority,
  status: 'in_progress' as CaseFileOperationalStatus,
  dueDate: '',
  dueDateNotes: '',
  notes: '',
};

export function CreateCaseFileDialog({
  open,
  defaultCaseId,
  defaultCase,
  onClose,
  onCreated,
}: {
  open: boolean;
  defaultCaseId?: number | null;
  defaultCase?: CaseRecord | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const toast = useToast();
  const { hasRole } = useAuth();
  const canCreateCompleted = hasRole('officer', 'assistant_secretary');
  const [form, setForm] = useState(EMPTY_FILE_FORM);
  const [step, setStep] = useState<1 | 2>(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [finalError, setFinalError] = useState<string | null>(null);
  const [createdFile, setCreatedFile] = useState<CaseFileRecord | null>(null);
  const [workflowStatus, setWorkflowStatus] = useState<
    'idle' | 'incomplete' | 'complete'
  >('idle');
  const { busy, error: actionError, run } = useAction();
  const lookups = usePhase4Lookups(open);
  const upload = useCaseFileDocumentUpload();
  const finalSubmitInFlight = useRef(false);

  useEffect(() => {
    if (open) {
      finalSubmitInFlight.current = false;
      setForm({
        ...EMPTY_FILE_FORM,
        caseId: defaultCaseId ? String(defaultCaseId) : '',
      });
      setStep(1);
      setValidationError(null);
      setFinalError(null);
      setCreatedFile(null);
      setWorkflowStatus('idle');
      upload.reset();
    }
  }, [open, defaultCaseId, upload.reset]);

  function patch(key: keyof typeof EMPTY_FILE_FORM, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const resolvedDefaultCase =
    defaultCase && defaultCaseId === defaultCase.id
      ? {
          id: defaultCase.id,
          label: caseLabel(defaultCase, defaultCase.id),
          status: defaultCase.status,
        }
      : null;

  const selectedCase = defaultCaseId
    ? resolvedDefaultCase
    : lookups.cases.find((item) => item.id === numeric(form.caseId));

  function validateDetails(): string | null {
    const caseId = numeric(form.caseId);
    if (!caseId || !form.fileName.trim()) {
      return t('အမှုနှင့် ဖိုင်အမည် လိုအပ်ပါသည်။');
    }
    if (defaultCaseId && caseId !== defaultCaseId) {
      return t('မိဘအမှုကို ပြောင်းလဲ၍ မရပါ။');
    }
    if (!selectedCase) {
      return t('ရွေးထားသော အမှုကို ခွင့်ပြုထားသော အမှုစာရင်းတွင် မတွေ့ပါ။');
    }
    if (!canMutateCaseFileUnderCase(selectedCase.status)) {
      return t('ပယ်ဖျက်ထားသော အမှုတွင် အမှုဖိုင် အသစ် မထည့်နိုင်ပါ။');
    }
    return null;
  }

  function reportUploadOutcome(
    outcome: CaseFileUploadResult,
    persistedFile: CaseFileRecord,
  ) {
    if (outcome.succeeded > 0) {
      setWorkflowStatus('complete');
      onCreated();
    } else {
      setWorkflowStatus('incomplete');
    }

    const message = t(
      'အမှုဖိုင် {p0} မှတ်ပုံတင်ပြီး။ Document {p1} မှတ်ပုံတင်ပြီး၊ {p2} မအောင်မြင်ပါ။',
      {
        p0: generatedFileNumberLabel(
          persistedFile.file_number,
          persistedFile.file_reference,
        ),
        p1: outcome.succeeded,
        p2: outcome.failed,
      },
    );

    if (outcome.failed > 0) {
      upload.setError(message);
      toast.error(COPY.actionFailedTitle, message);
    } else {
      toast.success(t('အမှုဖိုင်နှင့် Document များ ပြီးဆုံးပြီ'), message);
      onClose();
    }
  }

  async function handleFinalSubmit() {
    if (finalSubmitInFlight.current || busy || upload.busy) {
      return;
    }
    finalSubmitInFlight.current = true;
    try {
      setValidationError(null);
      setFinalError(null);

      if (!upload.hasFiles) {
        setFinalError(t('ဖိုင်တစ်ခုမျှ ရွေးမထားပါ။'));
        return;
      }
      if (!upload.reason.trim()) {
        upload.setError(t('အကြောင်းပြချက် လိုအပ်ပါသည်။'));
        return;
      }

      let persistedFile = createdFile;
      if (!persistedFile) {
        const detailError = validateDetails();
        if (detailError) {
          setValidationError(detailError);
          setStep(1);
          return;
        }
        const caseId = numeric(form.caseId);
        if (!caseId) {
          return;
        }
        const result = await run(() =>
          caseFilesApi.create({
            case_id: caseId,
            file_name: form.fileName.trim(),
            status: form.status,
            priority: form.priority,
            ...(optional(form.description)
              ? { description: optional(form.description) }
              : {}),
            ...(form.dueDate ? { due_date: form.dueDate } : {}),
            ...(optional(form.dueDateNotes)
              ? { due_date_notes: optional(form.dueDateNotes) }
              : {}),
            ...(optional(form.notes) ? { notes: optional(form.notes) } : {}),
          }),
        );
        if (!result) {
          return;
        }
        persistedFile = result;
        setCreatedFile(result);
        setStep(2);
        onCreated();
      }

      const outcome = await upload.uploadDocuments(persistedFile.id);
      reportUploadOutcome(outcome, persistedFile);
    } finally {
      finalSubmitInFlight.current = false;
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 1) {
      const detailError = validateDetails();
      if (detailError) {
        setValidationError(detailError);
        return;
      }
      setValidationError(null);
      setStep(2);
      return;
    }
    await handleFinalSubmit();
  }

  const showCompletion =
    createdFile !== null && workflowStatus !== 'idle';
  const completionTitle =
    workflowStatus === 'incomplete'
      ? t('အမှုဖိုင် ဖန်တီးပြီး Document အပ်လုဒ် မပြီးဆုံးပါ')
      : t('အမှုဖိုင်နှင့် Document များ ပြီးဆုံးပြီ');

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={t("အမှုဖိုင်အသစ် ထည့်သွင်းရန်")}
        wide
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={onClose}
              disabled={busy || upload.busy}
            >
              {COPY.cancel}
            </button>
            {createdFile ? (
              <>
                {upload.failedCount > 0 ? (
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => void handleFinalSubmit()}
                    disabled={
                      busy || upload.busy || upload.pendingCount === 0
                    }
                  >
                    {t('မအောင်မြင်သော ဖိုင်များ ပြန်လုပ်ရန်')}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="button button-primary"
                  onClick={onClose}
                  disabled={upload.busy}
                >
                  {workflowStatus === 'incomplete' ? COPY.close : t('ပြီးဆုံးပြီ')}
                </button>
              </>
            ) : step === 1 ? (
              <button
                type="submit"
                className="button button-primary"
                disabled={busy}
              >
                {t('အဆင့် ၂ သို့')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setStep(1)}
                  disabled={busy || upload.busy}
                >
                  {COPY.back}
                </button>
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={
                    busy ||
                    upload.busy ||
                    !upload.hasFiles ||
                    !upload.reason.trim()
                  }
                >
                  {busy || upload.busy ? (
                    <span className="spinner" aria-hidden="true" />
                  ) : null}
                  {t('အမှုဖိုင် ဖန်တီးပြီး Document များ ထည့်သွင်းရန်')}
                </button>
              </>
            )}
          </>
        }
      >
        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="case-wizard-steps" aria-label={t('မှတ်ပုံတင်အဆင့်များ')}>
            <span className={`case-wizard-step${step === 1 ? ' is-active' : ''}`}>
              1 · {t('အမှုဖိုင် အချက်အလက်')}
            </span>
            <span className={`case-wizard-step${step === 2 ? ' is-active' : ''}`}>
              2 · {t('Document များ (လိုအပ်သည်)')}
            </span>
          </div>
          <FormAlert>{validationError ?? finalError ?? actionError}</FormAlert>

          {showCompletion ? (
            <Alert
              variant={
                workflowStatus === 'complete' && upload.failedCount === 0
                  ? 'success'
                  : 'warning'
              }
              title={completionTitle}
            >
              {t('အမှုဖိုင် {p0} မှတ်ပုံတင်ပြီး။ Document {p1} မှတ်ပုံတင်ပြီး၊ {p2} မအောင်မြင်ပါ။', {
                p0: generatedFileNumberLabel(
                  createdFile?.file_number,
                  createdFile?.file_reference,
                ),
                p1: upload.successCount,
                p2: upload.failedCount,
              })}
            </Alert>
          ) : null}

          {step === 1 ? (
            <>
              {defaultCaseId ? (
                <Field
                  label={t('အမှု')}
                  htmlFor="file-create-case"
                  required
                  hint={t('ဤအမှုဖိုင်သည် ဖွင့်ထားသော အမှုနှင့် ချိတ်ဆက်ပါသည်။ မိဘအမှုကို ပြောင်းလဲ၍ မရပါ။')}
                >
                  <p className="readonly-field" id="file-create-case">
                    {selectedCase?.label ?? t('ရွေးထားသော အမှု')}
                  </p>
                </Field>
              ) : (
                <Field label={t('အမှု')} htmlFor="file-create-case" required>
                  <SearchableSelect
                    id="file-create-case"
                    value={form.caseId}
                    onChange={(value) => patch('caseId', value)}
                    options={lookups.cases
                      .filter((item) => canMutateCaseFileUnderCase(item.status))
                      .map((item) => ({
                        value: String(item.id),
                        label: item.label,
                      }))}
                    placeholder={t('အမှု ရွေးပါ')}
                    noOptionsLabel={t('ခွင့်ပြုထားသော အမှု မရှိပါ')}
                    disabled={lookups.loading}
                    required
                  />
                </Field>
              )}
              <Alert variant="info" title={COPY.fileNumber}>
                {t("ဖိုင်နံပါတ်နှင့် အကိုးအကားကို ဆာဗာမှ အလိုအလျောက် ဖန်တီးပါသည်။ စတင်မည့်အခြေအနေကို ရွေးချယ်ပါ။")}
              </Alert>
              <Field label={COPY.status} htmlFor="file-create-status" required>
                <select
                  id="file-create-status"
                  value={form.status}
                  onChange={(event) => patch('status', event.target.value)}
                  required
                >
                  <option value="in_progress">{CASE_FILE_STATUS_LABELS.in_progress}</option>
                  {canCreateCompleted ? (
                    <option value="completed">{CASE_FILE_STATUS_LABELS.completed}</option>
                  ) : null}
                </select>
              </Field>
              <Field label={t("ဦးစားပေး")} htmlFor="file-create-priority">
                <select
                  id="file-create-priority"
                  value={form.priority}
                  onChange={(event) => patch('priority', event.target.value)}
                >
                  {Object.entries(CASE_PRIORITY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field label={COPY.fileDueDate} htmlFor="file-create-due">
                <input
                  id="file-create-due"
                  type="date"
                  value={form.dueDate}
                  onChange={(event) => patch('dueDate', event.target.value)}
                />
              </Field>
              <Field label={t('သတ်မှတ်ရက် မှတ်ချက်')} htmlFor="file-create-due-notes">
                <textarea
                  id="file-create-due-notes"
                  value={form.dueDateNotes}
                  maxLength={2000}
                  onChange={(event) => patch('dueDateNotes', event.target.value)}
                  placeholder={t('သတ်မှတ်ရက်နှင့် ပတ်သက်သော မှတ်ချက်')}
                />
              </Field>
              <Field label={t("ဖိုင်အမည်")} htmlFor="file-create-name" required>
                <input
                  id="file-create-name"
                  value={form.fileName}
                  maxLength={255}
                  onChange={(event) => patch('fileName', event.target.value)}
                />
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
            </>
          ) : (
            <>
              <Alert variant="info" title={t('အဆင့် ၂ — Document များ ထည့်သွင်းရန်')}>
                {t('အနည်းဆုံး တစ်ဖိုင် ရွေးချယ်ပါ။ ဖိုင်များကို အမှုဖိုင်နှင့်အတူ တစ်ကြိမ်တည်း မှတ်ပုံတင်ပါသည်။')}
              </Alert>
              <CaseFileDocumentUploadFields
                controller={upload}
                contextLabel={
                  <>
                    <strong>{form.fileName.trim() || t('ဖိုင်အမည်')}</strong>
                    {' · '}
                    {selectedCase?.label ?? t('ရွေးထားသော အမှု')}
                  </>
                }
              />
            </>
          )}
        </form>
      </Modal>
    </>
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
  const [priority, setPriority] = useState<CasePriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [dueDateNotes, setDueDateNotes] = useState('');
  const [notes, setNotes] = useState('');
  const { busy, error: actionError, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setFileName(record.file_name);
      setDescription(record.description ?? '');
      setPriority(record.priority);
      setDueDate(record.due_date ?? '');
      setDueDateNotes(record.due_date_notes ?? '');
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
          priority,
          ...(optional(description) ? { description: optional(description) } : {}),
          due_date: dueDate || null,
          due_date_notes: dueDateNotes.trim(),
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
        <Alert variant="warning" title={t("မက်တာဒေတာ ပြင်ဆင်နိုင်သည့် အခြေအနေများ")}>
          {t("မူကြမ်း၊ လုပ်ဆောင်နေသည်၊ ဆိုင်းငံ့၊ ပြင်ပဆိုင်းငံ့၊ ပြန်လည်ဖွင့်ပြီး နှင့် အသက်ဝင် ဖိုင်များကို ပြင်ဆင်နိုင်ပါသည်။")}</Alert>
        <Field label={t("ဖိုင်အမည်")} htmlFor="file-edit-name" required>
          <input
            id="file-edit-name"
            value={fileName}
            maxLength={255}
            onChange={(event) => setFileName(event.target.value)}
          />
        </Field>
        <Field label={t("ဦးစားပေး")} htmlFor="file-edit-priority">
          <select
            id="file-edit-priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as CasePriority)}
          >
            {Object.entries(CASE_PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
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
        <Field label={t('သတ်မှတ်ရက် မှတ်ချက်')} htmlFor="file-edit-due-notes">
          <textarea
            id="file-edit-due-notes"
            value={dueDateNotes}
            maxLength={2000}
            onChange={(event) => setDueDateNotes(event.target.value)}
            placeholder={t('သတ်မှတ်ရက်နှင့် ပတ်သက်သော မှတ်ချက်')}
          />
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
      const targets = caseFileWorkflowTargets(record, roleCode);
      setTarget(targets[0] ?? 'draft');
      setReason('');
      setNotes('');
      setValidationError(null);
    }
  }, [open, record, roleCode]);

  const targets = record
    ? caseFileWorkflowTargets(record, roleCode)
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
