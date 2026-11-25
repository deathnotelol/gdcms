import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { ArchiveAction } from '../../archive.enums';
import { ArchiveHistoryQueryDto } from '../archive-history-query.dto/archive-history-query.dto';

export class ArchiveRecordHistoryQueryDto extends ArchiveHistoryQueryDto {
  @IsOptional()
  @IsEnum(ArchiveAction)
  action?: ArchiveAction;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_id?: number;
}
