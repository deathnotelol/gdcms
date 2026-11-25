import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import {
  AssignmentRequestAction,
  AssignmentRequestType,
} from '../../assignment-request.enums';

export class CreateAssignmentRequestDto {
  @IsEnum(AssignmentRequestType)
  request_type: AssignmentRequestType;

  @IsEnum(AssignmentRequestAction)
  action: AssignmentRequestAction;

  // Omit only for external/cross-department Officer entry; the Assistant
  // Secretary supplies the provisional Officer identity instead.
  @IsOptional()
  @IsInt()
  @Min(1)
  user_id?: number;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  external_officer_full_name?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(150)
  external_officer_email?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Matches(/^[A-Za-z0-9._-]+$/, {
    message: 'external_officer_username contains unsupported characters.',
  })
  @MaxLength(100)
  external_officer_username?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  target_department_id?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  target_section_id?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  assignment_id?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  mapping_id?: number;

  @IsOptional()
  @IsBoolean()
  is_responsible_officer?: boolean;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  @Matches(/\S/, { message: 'reason must not be empty.' })
  reason: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(2000)
  approval_evidence?: string;
}
