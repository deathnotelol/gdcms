export interface CaseTypeResponseDto {
  id: number;
  department_id: number;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_by: number;
  updated_by: number;
  created_at: Date;
  updated_at: Date;
}

export interface CaseTypePaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedCaseTypeResponseDto {
  data: CaseTypeResponseDto[];
  pagination: CaseTypePaginationDto;
}
