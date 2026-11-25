import {
  IsString,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

export class RestorePermissionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}