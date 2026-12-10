import { CentroVisibilityDto } from '../../base/dto/centro-visibility.dto';
import { IsArray, IsOptional, IsString } from 'class-validator';

export class StatsSummariesDto extends CentroVisibilityDto {
  @IsString()
  dateFrom: string; // ISO yyyy-mm-dd

  @IsString()
  dateTo: string; // ISO yyyy-mm-dd

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  status?: string[];
}
