import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { CreateUserDto } from './create-user.dto';

/**
 * Assignment fields are deliberately excluded. Changing Role or Department
 * through the profile endpoint must never create, close, or rewrite assignment
 * ledger rows; those changes belong to the explicit correction workflows.
 */
class UpdateUserFieldsDto extends OmitType(CreateUserDto, [
  'reason',
  'sectionId',
  'isResponsibleOfficer',
] as const) {}

export class UpdateUserDto extends PartialType(UpdateUserFieldsDto) {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
