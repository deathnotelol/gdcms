import { CaseType } from './case-type.entity/case-type.entity';
import { CaseTypeResponseDto } from './dto/case-type-response.dto/case-type-response.dto';

/** Explicit allow-listed projection; no user/security fields are joined. */
export function toCaseTypeResponse(value: CaseType): CaseTypeResponseDto {
  return {
    id: value.id,
    department_id: value.department_id,
    code: value.code,
    name: value.name,
    description: value.description ?? null,
    is_active: value.is_active,
    created_by: value.created_by,
    updated_by: value.updated_by,
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}
