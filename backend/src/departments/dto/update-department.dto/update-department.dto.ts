import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * Only Department metadata is editable. Relationships, Sections, users, and
 * status are intentionally absent; status changes use the dedicated routes.
 */
export class UpdateDepartmentDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code?: string;

  @IsOptional()
  @IsIn(['department', 'office'])
  unitType?: 'department' | 'office';
}
