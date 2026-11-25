import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
  MinLength,
  MaxLength,
} from 'class-validator';

export class InitialSectionAssignmentDto {
  @IsInt()
  @Min(1)
  user_id: number;

  @IsInt()
  @Min(1)
  section_id: number;

  @IsOptional()
  @IsBoolean()
  is_responsible_officer?: boolean = false;

  // UTC instant. The service rejects future-dated active assignments; the
  // generated active-uniqueness columns are not changed.
  @IsOptional()
  @IsDateString({ strict: true })
  start_date?: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  @Matches(/\S/, {
    message: 'Reason must not be empty.',
  })
  reason: string;
}