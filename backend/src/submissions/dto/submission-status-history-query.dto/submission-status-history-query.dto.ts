import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { SubmissionStatus } from '../../submission.enums';
import { SubmissionHistoryQueryDto } from '../submission-history-query.dto/submission-history-query.dto';

export class SubmissionStatusHistoryQueryDto extends SubmissionHistoryQueryDto {
  @IsOptional()
  @IsEnum(SubmissionStatus)
  status?: SubmissionStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_id?: number;
}
