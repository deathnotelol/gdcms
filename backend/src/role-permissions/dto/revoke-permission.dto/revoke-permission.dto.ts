import {
  IsString,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

export class RevokePermissionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}