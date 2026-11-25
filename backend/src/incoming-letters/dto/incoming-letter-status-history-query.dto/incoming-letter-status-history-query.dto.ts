import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { IncomingLetterStatus } from '../../incoming-letter.enums';
import { IncomingLetterHistoryQueryDto } from '../incoming-letter-history-query.dto/incoming-letter-history-query.dto';

export class IncomingLetterStatusHistoryQueryDto extends IncomingLetterHistoryQueryDto {
  @IsOptional()
  @IsEnum(IncomingLetterStatus)
  status?: IncomingLetterStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_id?: number;
}
