import {
  IsString,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

export class SectionStatusDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}