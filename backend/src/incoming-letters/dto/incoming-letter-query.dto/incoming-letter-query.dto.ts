import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { SecurityClassification } from '../../../security-classification.enum';
import { IncomingLetterStatus } from '../../incoming-letter.enums';
import { IncomingLetterHistoryQueryDto } from '../incoming-letter-history-query.dto/incoming-letter-history-query.dto';

export class IncomingLetterQueryDto extends IncomingLetterHistoryQueryDto {
  @IsOptional()
  @IsEnum(IncomingLetterStatus)
  status?: IncomingLetterStatus;

  @IsOptional()
  @IsEnum(SecurityClassification)
  classification?: SecurityClassification;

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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  assignee_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  created_by?: number;
}
