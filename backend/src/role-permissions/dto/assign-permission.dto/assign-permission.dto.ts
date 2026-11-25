import {
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

import { Type } from 'class-transformer';

export class AssignPermissionDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  permission_id: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}