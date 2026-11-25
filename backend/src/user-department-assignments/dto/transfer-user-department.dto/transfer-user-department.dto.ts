import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class TransferUserDepartmentDto {
  @IsInt()
  @Min(1)
  user_id: number;

  @IsInt()
  @Min(1)
  target_department_id: number;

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
