import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { CaseStatus } from '../../case-management.enums';
import { CaseHistoryQueryDto } from '../case-history-query.dto/case-history-query.dto';

export class CaseStatusHistoryQueryDto extends CaseHistoryQueryDto {
  @IsOptional()
  @IsEnum(CaseStatus)
  status?: CaseStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_id?: number;
}
