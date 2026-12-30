export interface Step6PaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/** Allow-listed user projection; never expose password/hash/token/security flags. */
export interface SafeStep6UserDto {
  id: number;
  username: string;
  fullName: string;
  position: string | null;
  email: string | null;
  departmentId: number | null;
  departmentName: string | null;
  sectionName: string | null;
  roleCode: string | null;
}

export interface SafeStep6DepartmentDto {
  id: number;
  name: string;
  code: string;
  unitType: 'department' | 'office';
  isActive: boolean;
}

export interface SafeStep6SectionDto {
  id: number;
  department_id: number;
  name: string;
  code: string;
  is_active: boolean;
}

export interface SafeStep6CaseSummaryDto {
  id: number;
  case_number: string;
  title: string;
  status: string;
  priority: string;
  department_id: number;
  section_id: number | null;
}

export interface SafeStep6CaseFileSummaryDto {
  id: number;
  case_id: number;
  file_number?: string | null;
  file_reference: string;
  file_name: string;
  status: string;
}
