import { COPY, getLocale, localizeMap, t } from './i18n';
import { formatUtcDate, formatUtcDateTime } from './date';
import { formatRoleLabel } from './navigation';
import type { BadgeVariant } from '../components/ui';
import {
  SECURITY_CLASSIFICATIONS,
  type DocumentRecord,
  type DocumentStatus,
  type OcrStatus,
  type IncomingLetter,
  type IncomingLetterStatus,
  type SafeStep6CaseFileSummary,
  type SafeStep6CaseSummary,
  type SafeStep6Department,
  type SafeStep6Section,
  type SafeStep6User,
  type SecurityClassification,
} from '../types/documents';

/**
 * Exact backend workflow transitions. `cancelled` is terminal.
 * The UI only offers these targets; the server remains authoritative.
 */
export const LETTER_TRANSITIONS: Record<
  IncomingLetterStatus,
  readonly IncomingLetterStatus[]
> = {
  registered: ['routed', 'in_progress', 'cancelled'],
  routed: ['in_progress', 'resolved', 'cancelled'],
  in_progress: ['resolved', 'cancelled'],
  resolved: ['closed'],
  closed: ['reopened'],
  reopened: ['in_progress', 'resolved', 'closed', 'cancelled'],
  cancelled: [],
};

export function letterTransitionTargets(
  status: IncomingLetterStatus,
): readonly IncomingLetterStatus[] {
  return LETTER_TRANSITIONS[status] ?? [];
}

export const LETTER_STATUS_LABELS: Record<IncomingLetterStatus, string> = localizeMap({
  registered: 'မှတ်ပုံတင်ပြီး',
  routed: 'လမ်းကြောင်းခွဲပြီး',
  in_progress: 'လုပ်ဆောင်နေသည်',
  resolved: 'ဖြေရှင်းပြီး',
  closed: 'ပိတ်သိမ်းပြီး',
  reopened: 'ပြန်လည်ဖွင့်ပြီး',
  cancelled: 'ပယ်ဖျက်ပြီး',
});

export function letterStatusLabel(status: IncomingLetterStatus | null | undefined): string {
  return status ? LETTER_STATUS_LABELS[status] ?? status : COPY.unknown;
}

export function isIncomingLetterMutable(
  letter: Pick<IncomingLetter, 'status'> | null | undefined,
): boolean {
  return Boolean(
    letter && letter.status !== 'closed' && letter.status !== 'cancelled',
  );
}

export function isDocumentMutable(
  document: Pick<DocumentRecord, 'status'> | null | undefined,
): boolean {
  return Boolean(document && document.status === 'active');
}

/** System Administrator and Executive Officer are read-only for routine work. */
export function canPerformRoutineStep6(
  roleCode: string | null | undefined,
): boolean {
  return roleCode !== 'system_administrator' && roleCode !== 'executive_officer';
}

/** Administrators and Executive Officers cannot download Step 6 resources. */
export function canDownloadStep6(
  roleCode: string | null | undefined,
  classification: SecurityClassification,
): boolean {
  if (!canPerformRoutineStep6(roleCode)) {
    return false;
  }
  if (roleCode === 'staff' && classification === 'top_secret') {
    return false;
  }
  return true;
}

/** Preview follows view rules; download remains a separate, stricter decision. */
export function canPreviewStep6(
  roleCode: string | null | undefined,
  classification: SecurityClassification,
): boolean {
  return !(classification === 'top_secret' && roleCode === 'system_administrator');
}

const PREVIEWABLE_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'image/jpeg',
  'image/png',
]);

export function isPreviewableMime(mimeType: string | null | undefined): boolean {
  return Boolean(mimeType && PREVIEWABLE_MIME_TYPES.has(mimeType));
}

/** Central classification rank mirror; heavier classification wins. */
export function stricterClassification(
  first: SecurityClassification,
  second: SecurityClassification,
): SecurityClassification {
  return SECURITY_CLASSIFICATIONS.indexOf(first) >=
    SECURITY_CLASSIFICATIONS.indexOf(second)
    ? first
    : second;
}

/** System administrators never see top_secret rows. */
export function canViewTopSecret(roleCode: string | null | undefined): boolean {
  return roleCode !== 'system_administrator';
}

export function classificationLabel(
  classification: SecurityClassification | null | undefined,
): string {
  switch (classification) {
    case 'unclassified':
      return t('အမျိုးအစား မသတ်မှတ်ရ');
    case 'public':
      return t('အများဆိုင်');
    case 'internal':
      return t('အတွင်းစာ');
    case 'restricted':
      return t('ကန့်သတ်');
    case 'confidential':
      return t('လျှို့ဝှက်');
    case 'secret':
      return t('အလွန်လျှို့ဝှက်');
    case 'top_secret':
      return t('အလွန်လျှို့ဝှက်ဆုံး');
    default:
      return COPY.none;
  }
}

export function classificationVariant(
  classification: SecurityClassification,
): BadgeVariant {
  switch (classification) {
    case 'unclassified':
    case 'public':
      return 'success';
    case 'internal':
      return 'info';
    case 'restricted':
      return 'warning';
    case 'confidential':
      return 'brand';
    case 'secret':
    case 'top_secret':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function classificationTone(
  classification: SecurityClassification,
): string {
  return classification === 'top_secret'
    ? 'badge badge-critical'
    : 'badge';
}

export function letterStatusVariant(
  status: IncomingLetterStatus,
): BadgeVariant {
  switch (status) {
    case 'registered':
      return 'neutral';
    case 'routed':
      return 'info';
    case 'in_progress':
      return 'brand';
    case 'resolved':
      return 'success';
    case 'closed':
      return 'neutral';
    case 'reopened':
      return 'warning';
    case 'cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function documentStatusVariant(status: DocumentStatus): BadgeVariant {
  return status === 'active' ? 'success' : 'neutral';
}

export function documentStatusLabel(status: DocumentStatus): string {
  return status === 'active' ? t('အသက်ဝင်') : t('မော်ကွန်းတင်');
}

export const OCR_STATUS_LABELS: Record<OcrStatus, string> = {
  not_required: t('မလိုအပ်ပါ'),
  pending: t('ဆိုင်းငံ့ထားသည်'),
  processing: t('လုပ်ဆောင်နေသည်'),
  completed: t('ပြီးစီးပြီး'),
  failed: t('မအောင်မြင်ပါ'),
};

export function ocrStatusLabel(status: OcrStatus | null | undefined): string {
  return status ? OCR_STATUS_LABELS[status] ?? status : COPY.none;
}

export function ocrStatusVariant(status: OcrStatus | null | undefined): BadgeVariant {
  switch (status) {
    case 'completed':
      return 'success';
    case 'processing':
      return 'brand';
    case 'pending':
      return 'warning';
    case 'failed':
      return 'danger';
    case 'not_required':
      return 'neutral';
    default:
      return 'neutral';
  }
}

export function step6UserPrimary(
  user: SafeStep6User | null | undefined,
): string {
  if (!user) {
    return t('မသိရှိပါ');
  }
  return user.fullName || user.username;
}

export function step6UserSecondary(
  user: SafeStep6User | null | undefined,
): string {
  if (!user) {
    return '';
  }
  return [user.username, formatRoleLabel(user.roleCode)]
    .filter(Boolean)
    .join(' · ');
}

export function step6UserLabel(user: SafeStep6User | null | undefined): string {
  if (!user) {
    return t('မသိရှိပါ');
  }
  return user.fullName || user.username;
}

export function departmentLabel(
  department: SafeStep6Department | null | undefined,
  _fallbackId?: number | null,
): string {
  if (department) {
    return `${department.name} (${department.code})`;
  }
  return t('ဌာန မရနိုင်ပါ');
}

export function sectionLabel(
  section: SafeStep6Section | null | undefined,
  _fallbackId?: number | null,
): string {
  if (section) {
    return `${section.name} (${section.code})`;
  }
  return t('ဌာနခွဲ မရနိုင်ပါ');
}

export function caseLabel(
  caseRecord: SafeStep6CaseSummary | null | undefined,
  _fallbackId?: number | null,
): string {
  if (caseRecord) {
    return `${caseRecord.case_number} — ${caseRecord.title}`;
  }
  return t('အမှု မရနိုင်ပါ');
}

export function caseFileLabel(
  caseFile: SafeStep6CaseFileSummary | null | undefined,
  _fallbackId?: number | null,
): string {
  if (caseFile) {
    const number = caseFile.file_number || caseFile.file_reference;
    return `${number} — ${caseFile.file_name}`;
  }
  return t('အမှုဖိုင် မရနိုင်ပါ');
}

export function formatFileSize(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const bytes = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) {
    return String(value);
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = bytes / 1024;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

export function formatExactFileSize(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const bytes = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(bytes)) {
    return String(value);
  }
  return new Intl.NumberFormat(
    getLocale() === 'en' ? 'en-GB' : 'my-MM-u-nu-latn',
  ).format(bytes);
}

export function receivedAtLabel(value: string | null | undefined): string {
  return value ? formatUtcDateTime(value) : '—';
}

export function receivedDateLabel(value: string | null | undefined): string {
  return value ? formatUtcDate(value) : '—';
}

export function isSha256(value: string): boolean {
  return /^[a-f0-9]{64}$/.test(value.trim().toLowerCase());
}

export function isDigitString(value: string): boolean {
  return /^\d+$/.test(value.trim());
}

/** Convert a `YYYY-MM-DD` date input into an explicit UTC ISO timestamp. */
export function utcDateInputToIso(value: string): string {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}T00:00:00.000Z`;
}

/** Metadata-only receipt fields; storage locations are never persisted. */
const RECEIPT_FIELDS = [
  'document_id',
  'document_number',
  'title',
  'version_id',
  'version_number',
  'classification',
  'storage_provider',
  'mime_type',
  'file_size',
  'original_filename',
  'downloaded_by',
  'downloaded_at',
  'reason',
] as const;

/** Save the server's auditable download receipt as a local JSON file. */
export function saveDownloadReceipt(
  receipt: Record<string, unknown>,
  filename: string,
): void {
  const safeReceipt: Record<string, unknown> = {};
  for (const key of RECEIPT_FIELDS) {
    if (receipt[key] !== undefined) {
      safeReceipt[key] = receipt[key];
    }
  }
  const blob = new Blob([JSON.stringify(safeReceipt, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
