import { CentroVisibilityDto } from '../../base/dto/centro-visibility.dto';
import { IsOptional, IsString } from 'class-validator';

export class CoordSummaryQueryDto extends CentroVisibilityDto {
  @IsOptional()
  @IsString()
  dateFrom?: string;

  @IsOptional()
  @IsString()
  dateTo?: string;
}
