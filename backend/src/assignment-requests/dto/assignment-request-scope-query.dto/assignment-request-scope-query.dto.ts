import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

import { AssignmentRequestHistoryQueryDto } from '../assignment-request-history-query.dto/assignment-request-history-query.dto';

/**
 * Query for scoped request lists. Filters are always intersected with the
 * actor's department/section scope inside the service.
 */
export class AssignmentRequestScopeQueryDto extends AssignmentRequestHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  user_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  requester_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  department_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  section_id?: number;
}
