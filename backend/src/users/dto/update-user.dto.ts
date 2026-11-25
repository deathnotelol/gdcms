import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { CreateUserDto } from './create-user.dto';

class UpdateUserFieldsDto extends OmitType(CreateUserDto, ['reason'] as const) {}

export class UpdateUserDto extends PartialType(UpdateUserFieldsDto) {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
