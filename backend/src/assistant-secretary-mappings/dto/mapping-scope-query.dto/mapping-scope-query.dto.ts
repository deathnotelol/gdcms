import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

import { MappingHistoryQueryDto } from '../mapping-history-query.dto/mapping-history-query.dto';

/**
 * Query for the department-scoped history endpoints.
 *
 * Filters are always intersected with the actor's permitted scope inside the
 * service; they can never widen access.
 */
export class MappingScopeQueryDto extends MappingHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  user_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  department_id?: number;
}
