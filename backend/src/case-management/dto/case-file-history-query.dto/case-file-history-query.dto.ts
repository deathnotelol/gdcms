import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { CaseFileStatus } from '../../case-management.enums';
import { CaseHistoryQueryDto } from '../case-history-query.dto/case-history-query.dto';

export class CaseFileHistoryQueryDto extends CaseHistoryQueryDto {
  @IsOptional()
  @IsEnum(CaseFileStatus)
  status?: CaseFileStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_id?: number;
}
