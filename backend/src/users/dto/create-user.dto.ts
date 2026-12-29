
import {
  IsBoolean,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEmail,
  IsInt,
  Min,
  MinLength,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  username: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  position?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @IsOptional()
  @IsInt()
  departmentId?: number;

  @IsInt()
  roleId: number;

  /**
   * Optional initial Section assignment. It becomes mandatory when the user
   * is designated as a Responsible Officer; the service enforces the same
   * invariant for callers that bypass class-validator.
   */
  @ValidateIf(
    (user: CreateUserDto) =>
      user.isResponsibleOfficer === true || user.sectionId !== undefined,
  )
  @IsInt()
  @Min(1)
  sectionId?: number;

  @IsOptional()
  @IsBoolean()
  isResponsibleOfficer?: boolean;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
