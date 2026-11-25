import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

import { CaseHistoryQueryDto } from '../case-history-query.dto/case-history-query.dto';

export class CaseFileDueDateHistoryQueryDto extends CaseHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  changed_by?: number;
}
