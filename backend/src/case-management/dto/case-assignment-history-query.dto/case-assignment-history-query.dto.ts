import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

import { CaseHistoryQueryDto } from '../case-history-query.dto/case-history-query.dto';

export class CaseAssignmentHistoryQueryDto extends CaseHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  assignee_id?: number;
}
