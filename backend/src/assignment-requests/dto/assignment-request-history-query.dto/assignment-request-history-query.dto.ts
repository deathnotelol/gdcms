import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

import {
  AssignmentRequestAction,
  AssignmentRequestStatus,
  AssignmentRequestType,
} from '../../assignment-request.enums';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class AssignmentRequestHistoryQueryDto {
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(DATE_ONLY_PATTERN, {
    message: 'from_date must use YYYY-MM-DD format.',
  })
  from_date?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(DATE_ONLY_PATTERN, {
    message: 'to_date must use YYYY-MM-DD format.',
  })
  to_date?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(DATE_ONLY_PATTERN, {
    message: 'fromDate must use YYYY-MM-DD format.',
  })
  fromDate?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(DATE_ONLY_PATTERN, {
    message: 'toDate must use YYYY-MM-DD format.',
  })
  toDate?: string;

  @IsOptional()
  @IsEnum(AssignmentRequestStatus)
  status?: AssignmentRequestStatus;

  @IsOptional()
  @IsEnum(AssignmentRequestType)
  request_type?: AssignmentRequestType;

  @IsOptional()
  @IsEnum(AssignmentRequestAction)
  action?: AssignmentRequestAction;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
