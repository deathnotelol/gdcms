import { Type, Transform } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

class AdministrativeSectionAssignmentDto {
  @IsInt()
  @Min(1)
  user_id: number;

  @IsOptional()
  @IsBoolean()
  is_responsible_officer?: boolean = false;
}

export class AdministrativeSectionCorrectionDto {
  @IsInt()
  @Min(1)
  section_id: number;

  /**
   * Full replacement roster for the Section. Every user listed here receives
   * a new active row; all other active rows for the Section are closed in the
   * same transaction.
   */
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AdministrativeSectionAssignmentDto)
  assignments: AdministrativeSectionAssignmentDto[];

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
