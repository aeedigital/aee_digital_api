import { TEST_REGIONAL_ID } from '../../domain/entities/test-regional';
import { Injectable } from '@nestjs/common';
import { Regional } from '../../domain/entities/regional';
import {
  CreateRegionalInput,
  RegionalFilter,
  RegionalOverviewFilter,
  RegionalOverviewItem,
  RegionalRepository,
  UpdateRegionalInput,
} from '../../domain/repositories/regional.repository';
import { BaseMemoryRepository } from './base.memory.repository';

@Injectable()
export class RegionaisMemoryRepository
  extends BaseMemoryRepository<
    Regional,
    CreateRegionalInput,
    UpdateRegionalInput,
    RegionalFilter
  >
  implements RegionalRepository
{
  protected matchesFilter(regional: Regional, filter: RegionalFilter = {}): boolean {
    const { excludeTest, ...fields } = filter;
    return (!excludeTest || regional.id !== TEST_REGIONAL_ID) && super.matchesFilter(regional, fields);
  }

  async overview(_filter: RegionalOverviewFilter): Promise<RegionalOverviewItem[]> {
    return [];
  }

  async overviewBase(): Promise<RegionalOverviewItem[]> {
    return [];
  }
}
