import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class DepartmentAssignmentHistoryQueryDto {
  // Accepted date format is a UTC calendar day (YYYY-MM-DD).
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

  // camelCase aliases supported for clients following the review spec.
  // Conflicting aliases are rejected in the service layer.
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
