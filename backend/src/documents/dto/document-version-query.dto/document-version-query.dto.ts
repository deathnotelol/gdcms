import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { SecurityClassification } from '../../../security-classification.enum';
import { DocumentHistoryQueryDto } from '../document-history-query.dto/document-history-query.dto';

export class DocumentVersionQueryDto extends DocumentHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version_number?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  uploaded_by?: number;

  @IsOptional()
  @IsEnum(SecurityClassification)
  classification?: SecurityClassification;
}
