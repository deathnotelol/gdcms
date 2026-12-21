import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/** Query for the Admin-only Section roster/candidate correction options. */
export class AdministrativeCorrectionSectionQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  section_id: number;
}

export class AdministrativeCorrectionCandidateQueryDto extends AdministrativeCorrectionSectionQueryDto {
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  query?: string;
}
