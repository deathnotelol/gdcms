import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

import { SubmissionHistoryQueryDto } from '../submission-history-query.dto/submission-history-query.dto';

export class SubmissionRoutingHistoryQueryDto extends SubmissionHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  to_department_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  to_section_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  to_assignee_id?: number;
}
