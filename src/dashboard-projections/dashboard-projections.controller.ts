import {
  BadRequestException,
  NotFoundException,
  Controller,
  Get,
  Param,
  Query,
  ValidationPipe,
} from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';
import { CadastroInfoAppService } from '../application/cadastro-info/cadastro-info.service';
import { hideTestRecords } from '../base/test-visibility.middleware';
import { TEST_REGIONAL_ID } from '../domain/entities/test-regional';
import { DashboardProjectionsService } from './dashboard-projections.service';

class ProjectionRangeDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}

@Controller('dashboard-projections')
export class DashboardProjectionsController {
  constructor(
    private readonly projections: DashboardProjectionsService,
    private readonly cadastroInfo: CadastroInfoAppService,
  ) {}

  @Get('global')
  async global(@Query(ValidationPipe) range: ProjectionRangeDto) {
    return this.query('global', undefined, range);
  }

  @Get('regions/:id')
  async region(
    @Param('id') id: string,
    @Query(ValidationPipe) range: ProjectionRangeDto,
  ) {
    return this.query('region', id, range);
  }

  private async query(
    scopeType: 'global' | 'region',
    scopeId: string | undefined,
    range: ProjectionRangeDto,
  ) {
    if (Boolean(range.from) !== Boolean(range.to)) {
      throw new BadRequestException('from and to must be provided together');
    }
    if (range.from && range.to && range.from > range.to) {
      throw new BadRequestException('from must be before or equal to to');
    }
    const hide = hideTestRecords();
    if (hide && scopeId === TEST_REGIONAL_ID) {
      throw new NotFoundException('Regional not found');
    }
    const active = await this.cadastroInfo.findActive();
    const query = { scopeType, scopeId, cycleId: active.cycleId, from: range.from, to: range.to };
    if (!hide || scopeType !== 'global') return this.projections.query(query);

    const [global, test] = await Promise.all([
      this.projections.query(query),
      this.projections.query({ ...query, scopeType: 'region', scopeId: TEST_REGIONAL_ID }),
    ]);
    if (!test.found) return global;
    const dailyActivity = Object.fromEntries(
      Object.entries(global.dailyActivity || {}).map(([day, total]) => [
        day, Math.max(0, total - (test.dailyActivity?.[day] || 0)),
      ]),
    );
    return {
      ...global,
      dailyActivity,
      totals: {
        totalCenters: Math.max(0, global.totals.totalCenters - test.totals.totalCenters),
        respondingCenters: Math.max(0, global.totals.respondingCenters - test.totals.respondingCenters),
        finishedCenters: Math.max(0, global.totals.finishedCenters - test.totals.finishedCenters),
      },
    };
  }
}
