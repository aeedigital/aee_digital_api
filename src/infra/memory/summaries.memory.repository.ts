import { hideTestRecords } from '../../base/test-visibility.middleware';
import { Inject, Injectable } from '@nestjs/common';
import { CentroRepository } from '../../domain/repositories/centro.repository';
import { CENTRO_REPOSITORY } from '../../domain/repositories/repository.tokens';
import { isInactiveCentroStatus } from '../../domain/entities/centro-status';
import { Summary } from '../../domain/entities/summary';
import {
  CreateSummaryInput,
  SummaryFilter,
  SummaryRepository,
  SummaryManyFilter,
  SummaryStatsParams,
  SummaryStatsResult,
  UpdateSummaryInput,
} from '../../domain/repositories/summary.repository';
import { BaseMemoryRepository } from './base.memory.repository';

@Injectable()
export class SummariesMemoryRepository
  extends BaseMemoryRepository<
    Summary,
    CreateSummaryInput,
    UpdateSummaryInput,
    SummaryFilter
  >
  implements SummaryRepository
{
  constructor(@Inject(CENTRO_REPOSITORY) private readonly centros: CentroRepository) {
    super();
  }

  async findAll(filter?: SummaryFilter): Promise<Summary[]> {
    const { excludeCentroIds, ...fields } = filter || {};
    let items = await super.findAll(fields);
    if (excludeCentroIds?.length) {
      const excluded = new Set(excludeCentroIds);
      items = items.filter((item) => !excluded.has(item.centroId));
    }
    if (filter?.dateFrom || filter?.dateTo) {
      items = items.filter((s) => {
        const created = s.createdAt || new Date();
        const after = filter.dateFrom ? created >= filter.dateFrom : true;
        const before = filter.dateTo ? created <= filter.dateTo : true;
        return after && before;
      });
    }
    if (filter?.skip) items = items.slice(filter.skip);
    if (filter?.limit) items = items.slice(0, filter.limit);
    return items;
  }

  async stats(params: SummaryStatsParams): Promise<SummaryStatsResult> {
    const testCenters = hideTestRecords() ? await this.centros.findAll({ onlyTest: true }) : [];
    const items = await this.findAll({
      dateFrom: params.dateFrom, dateTo: params.dateTo,
      excludeCentroIds: testCenters.map((center) => center.id),
    });
    const centros = await this.centros.findAll();
    const inactive = new Set(
      params.includeInactive
        ? []
        : centros.filter((centro) => isInactiveCentroStatus(centro.status)).map((centro) => centro.id),
    );
    const eventsByDay: Record<string, number> = {};
    const centers = new Set<string>();
    for (const s of items) {
      if (inactive.has(s.centroId)) continue;
      const day = (s.createdAt || new Date()).toISOString().slice(0, 10);
      eventsByDay[day] = (eventsByDay[day] || 0) + 1;
      centers.add(s.centroId);
    }
    return {
      eventsByDay,
      respondedCount: centers.size,
      totalCentros: centros.length - inactive.size,
    };
  }

  async findByCentroIds(filter: SummaryManyFilter): Promise<Summary[]> {
    const items = await this.findAll({
      dateFrom: filter.dateFrom,
      dateTo: filter.dateTo,
    });
    const filtered = items.filter((s) => filter.centroIds.includes(s.centroId));
    const sorted = [...filtered].sort((a, b) =>
      (filter.sort?.updatedAt ?? -1) === -1
        ? (b.updatedAt?.getTime() || 0) - (a.updatedAt?.getTime() || 0)
        : (a.updatedAt?.getTime() || 0) - (b.updatedAt?.getTime() || 0),
    );
    return sorted;
  }

  async findLatestByCentroIds(filter: SummaryManyFilter): Promise<Summary[]> {
    const items = await this.findAll({
      dateFrom: filter.dateFrom,
      dateTo: filter.dateTo,
    });
    const filtered = items.filter((s) => filter.centroIds.includes(s.centroId));
    const latestByCentro = new Map<string, Summary>();
    for (const item of filtered) {
      const current = latestByCentro.get(item.centroId);
      if (!current) {
        latestByCentro.set(item.centroId, item);
        continue;
      }
      const currentTime = current.updatedAt?.getTime() || current.createdAt?.getTime() || 0;
      const itemTime = item.updatedAt?.getTime() || item.createdAt?.getTime() || 0;
      if (itemTime > currentTime) {
        latestByCentro.set(item.centroId, item);
      }
    }
    return Array.from(latestByCentro.values());
  }
}
