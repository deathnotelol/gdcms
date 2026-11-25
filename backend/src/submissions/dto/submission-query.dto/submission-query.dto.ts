import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { SecurityClassification } from '../../../security-classification.enum';
import { SubmissionStatus, SubmissionType } from '../../submission.enums';
import { SubmissionHistoryQueryDto } from '../submission-history-query.dto/submission-history-query.dto';

export class SubmissionQueryDto extends SubmissionHistoryQueryDto {
  @IsOptional()
  @IsEnum(SubmissionStatus)
  status?: SubmissionStatus;

  @IsOptional()
  @IsEnum(SubmissionType)
  submission_type?: SubmissionType;

  @IsOptional()
  @IsEnum(SecurityClassification)
  classification?: SecurityClassification;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  case_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  case_file_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  document_id?: number;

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
  created_by?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  assignee_id?: number;
}
