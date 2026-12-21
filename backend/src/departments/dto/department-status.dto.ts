import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DepartmentStatusDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
