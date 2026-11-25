import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

import { IncomingLetterHistoryQueryDto } from '../incoming-letter-history-query.dto/incoming-letter-history-query.dto';

export class IncomingLetterRoutingHistoryQueryDto extends IncomingLetterHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_id?: number;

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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  case_id?: number;
}
