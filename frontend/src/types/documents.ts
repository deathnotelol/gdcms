/**
 * Frontend mirrors of the Step 4 Incoming Letters & Documents contracts.
 *
 * Casing follows the API exactly: Step 6 columns are snake_case, while the
 * allow-listed user/department projections are camelCase. Storage paths, keys,
 * buckets and secret fields are intentionally absent from every response type.
 */

export const SECURITY_CLASSIFICATIONS = [
  'unclassified',
  'public',
  'internal',
  'restricted',
  'confidential',
  'secret',
  'top_secret',
] as const;

export type SecurityClassification = (typeof SECURITY_CLASSIFICATIONS)[number];

export const INCOMING_LETTER_STATUSES = [
  'registered',
  'routed',
  'in_progress',
  'resolved',
  'closed',
  'reopened',
  'cancelled',
] as const;

export type IncomingLetterStatus = (typeof INCOMING_LETTER_STATUSES)[number];

export const DOCUMENT_STATUSES = ['active', 'archived'] as const;

export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const OCR_STATUSES = [
  'not_required',
  'pending',
  'processing',
  'completed',
  'failed',
] as const;

export type OcrStatus = (typeof OCR_STATUSES)[number];

export const STORAGE_PROVIDERS = [
  'local',
  's3',
  'azure_blob',
  'gcs',
  'other',
] as const;

export type StorageProvider = (typeof STORAGE_PROVIDERS)[number];

/** Explicit allow-listed user projection; never contains secrets or flags. */
export interface SafeStep6User {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  departmentId: number | null;
  roleCode: string | null;
}

export interface SafeStep6Department {
  id: number;
  name: string;
  code: string;
  unitType: 'department' | 'office';
  isActive: boolean;
}

export interface SafeStep6Section {
  id: number;
  department_id: number;
  name: string;
  code: string;
  is_active: boolean;
}

export interface SafeStep6CaseSummary {
  id: number;
  case_number: string;
  title: string;
  status: string;
  priority: string;
  department_id: number;
  section_id: number | null;
}

export interface SafeStep6CaseFileSummary {
  id: number;
  case_id: number;
  file_reference: string;
  file_number?: string | null;
  file_name: string;
  status: string;
  category: string;
  due_date?: string | null;
  classification?: SecurityClassification | null;
}

/* -------------------------------------------------------------------------- */
/* Incoming letters                                                           */
/* -------------------------------------------------------------------------- */

export interface IncomingLetterStatusHistory {
  id: number;
  letter_id: number;
  from_status: IncomingLetterStatus | null;
  to_status: IncomingLetterStatus;
  actor_id: number;
  actor: SafeStep6User | null;
  reason: string;
  notes: string | null;
  created_at: string;
}

export interface IncomingLetterRoutingHistory {
  id: number;
  letter_id: number;
  from_department_id: number | null;
  from_department: SafeStep6Department | null;
  to_department_id: number | null;
  to_department: SafeStep6Department | null;
  from_section_id: number | null;
  from_section: SafeStep6Section | null;
  to_section_id: number | null;
  to_section: SafeStep6Section | null;
  from_case_id: number | null;
  from_case: SafeStep6CaseSummary | null;
  to_case_id: number | null;
  to_case: SafeStep6CaseSummary | null;
  from_assignee_id: number | null;
  from_assignee: SafeStep6User | null;
  to_assignee_id: number | null;
  to_assignee: SafeStep6User | null;
  actor_id: number;
  actor: SafeStep6User | null;
  reason: string;
  notes: string | null;
  created_at: string;
}

/** List items carry empty history arrays; detail carries populated arrays. */
export interface IncomingLetter {
  id: number;
  registry_number: string;
  reference_number: string | null;
  sender: string;
  subject: string;
  description: string | null;
  classification: SecurityClassification;
  status: IncomingLetterStatus;
  received_at: string;
  department_id: number;
  department: SafeStep6Department | null;
  section_id: number | null;
  section: SafeStep6Section | null;
  case_id: number | null;
  case: SafeStep6CaseSummary | null;
  assigned_to_id: number | null;
  assignee: SafeStep6User | null;
  created_by: number;
  creator: SafeStep6User | null;
  last_actor_id: number | null;
  last_actor: SafeStep6User | null;
  routed_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  status_history: IncomingLetterStatusHistory[];
  routing_history: IncomingLetterRoutingHistory[];
  created_at: string;
  updated_at: string;
}

export interface IncomingLetterListQuery {
  search?: string;
  status: IncomingLetterStatus | '';
  classification: SecurityClassification | '';
  department_id: number | '';
  section_id: number | '';
  case_id: number | '';
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}

export interface IncomingLetterHistoryQuery {
  status?: IncomingLetterStatus | '';
  actor_id?: number | '';
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}

export interface IncomingLetterRoutingQuery {
  actor_id?: number | '';
  department_id?: number | '';
  section_id?: number | '';
  case_id?: number | '';
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}

export interface CreateIncomingLetterBody {
  registry_number: string;
  reference_number?: string;
  sender: string;
  subject: string;
  received_date: string;
  description?: string;
  classification: SecurityClassification;
  department_id?: number;
  section_id?: number;
  case_id?: number;
  assignee_id?: number;
  notes?: string;
}

export interface UpdateIncomingLetterBody {
  sender?: string;
  subject?: string;
  received_date?: string;
  description?: string;
  classification?: SecurityClassification;
  reason?: string;
  notes?: string;
}

export interface RouteIncomingLetterBody {
  department_id?: number;
  section_id?: number;
  case_id?: number;
  assignee_id?: number;
  reason: string;
  notes?: string;
}

export interface ChangeIncomingLetterStatusBody {
  status: IncomingLetterStatus;
  reason: string;
  notes?: string;
}

/* -------------------------------------------------------------------------- */
/* Documents & immutable versions                                             */
/* -------------------------------------------------------------------------- */

export interface DocumentVersion {
  id: number;
  document_id: number;
  version_number: number;
  classification: SecurityClassification;
  storage_provider: StorageProvider;
  mime_type: string;
  /** Returned as a decimal string by the backend. */
  file_size: string;
  sha256_checksum: string;
  original_filename: string;
  reason: string;
  notes: string | null;
  ocr_status: OcrStatus;
  ocr_extracted_text: string | null;
  ocr_completed_at: string | null;
  ocr_error: string | null;
  is_source_of_truth: boolean;
  uploaded_by: number;
  uploader: SafeStep6User | null;
  created_at: string;
}

/** List items carry an empty `versions` array; detail populates versions. */
export interface DocumentRecord {
  id: number;
  document_number: string;
  title: string;
  description: string | null;
  classification: SecurityClassification;
  status: DocumentStatus;
  incoming_letter_id: number | null;
  case_id: number | null;
  case: SafeStep6CaseSummary | null;
  case_file_id: number | null;
  case_file: SafeStep6CaseFileSummary | null;
  department_id: number;
  department: SafeStep6Department | null;
  section_id: number | null;
  section: SafeStep6Section | null;
  current_version_id: number | null;
  current_version: DocumentVersion | null;
  created_by: number;
  creator: SafeStep6User | null;
  last_actor_id: number | null;
  last_actor: SafeStep6User | null;
  archived_by: number | null;
  archiver: SafeStep6User | null;
  archived_at: string | null;
  versions: DocumentVersion[];
  created_at: string;
  updated_at: string;
}

export interface DocumentListQuery {
  case_number?: string;
  case_file_number?: string;
  title?: string;
  original_filename?: string;
  status: DocumentStatus | '';
  classification: SecurityClassification | '';
  incoming_letter_id: number | '';
  case_id: number | '';
  case_file_id: number | '';
  department_id?: number | '';
  section_id?: number | '';
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}

export interface DocumentVersionQuery {
  classification?: SecurityClassification | '';
  version_number?: number | '';
  uploaded_by?: number | '';
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}

export interface UploadDocumentBody {
  document_number?: string;
  title: string;
  description?: string;
  classification: SecurityClassification;
  incoming_letter_id?: number;
  /** Case and Department/Section scope are derived from the Case File. */
  case_file_id: number;
  reason: string;
  notes?: string;
}

export interface UploadDocumentVersionBody {
  classification?: SecurityClassification;
  reason: string;
  notes?: string;
}

export interface RenameDocumentBody {
  title: string;
  reason: string;
}

export interface UpdateDocumentBody {
  title?: string;
  description?: string;
  classification?: SecurityClassification;
  reason?: string;
  notes?: string;
}

export interface ChangeDocumentStatusBody {
  status: DocumentStatus;
  reason: string;
  notes?: string;
}

/** Server-side OCR metadata update; not exposed in the normal user form. */
export interface UpdateDocumentVersionOcrBody {
  ocr_status: OcrStatus;
  ocr_extracted_text?: string | null;
  ocr_completed_at?: string | null;
  ocr_error?: string | null;
}

/** Download endpoints return auditable metadata only — never file bytes. */
export interface DocumentDownloadReceipt {
  document_id: number;
  document_number: string;
  title: string;
  version_id: number;
  version_number: number;
  classification: SecurityClassification;
  storage_provider: StorageProvider;
  mime_type: string;
  file_size: string;
  sha256_checksum: string;
  original_filename: string;
  downloaded_by: number;
  downloaded_at: string;
  reason: string;
}
