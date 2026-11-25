
import {
  IsString,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

export class DeletePermissionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}