import { IsIn, IsOptional } from 'class-validator';

export class CentroVisibilityDto {
  @IsOptional()
  @IsIn(['true', 'false'])
  includeInactive?: 'true' | 'false';
}
