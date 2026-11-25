import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

import { AssignmentHistoryQueryDto } from '../assignment-history-query.dto/assignment-history-query.dto';

/**
 * Query for the department/section-scoped history endpoints.
 *
 * Filters are always intersected with the actor's permitted scope inside the
 * service; they can never widen access.
 */
export class AssignmentScopeQueryDto extends AssignmentHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  user_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  section_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  department_id?: number;
}
