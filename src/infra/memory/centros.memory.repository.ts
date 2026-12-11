import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Centro,
  CentroLocation,
  PENDING_CENTRO_STATUS,
  SummarySourceVersion,
} from '../../domain/entities/centro';
import {
  CentroAddress,
  CentroFilter,
  CentroRepository,
  CentroSummaryProfile,
  CreateCentroInput,
  isSummarySourceVersionNewer,
  UpdateCentroInput,
} from '../../domain/repositories/centro.repository';
import { isInactiveCentroStatus } from '../../domain/entities/centro-status';
import { hideTestRecords } from '../../base/test-visibility.middleware';
import { isTestCentro } from '../../domain/entities/test-regional';
import { BaseMemoryRepository } from './base.memory.repository';

@Injectable()
export class CentrosMemoryRepository
  extends BaseMemoryRepository<Centro, CreateCentroInput, UpdateCentroInput, CentroFilter>
  implements CentroRepository
{
  async applySummaryProfileIfNewer(
    id: string,
    sourceVersion: SummarySourceVersion,
    profile: CentroSummaryProfile,
  ): Promise<boolean> {
    const current = await this.findById(id);
    if (!current) {
      throw new NotFoundException('Centro not found');
    }
    if (
      !isSummarySourceVersionNewer(
        sourceVersion,
        current.summarySourceVersion,
      )
    ) {
      return false;
    }

    const { telefone, site, ...fields } = profile;
    const updated = await this.update(id, {
      ...fields,
      ...(telefone === null || telefone === undefined ? {} : { telefone }),
      ...(site === null || site === undefined ? {} : { site }),
    } as UpdateCentroInput);
    if (telefone === null) delete updated.telefone;
    if (site === null) delete updated.site;

    const versioned = { ...updated, summarySourceVersion: sourceVersion };
    this.store.set(id, versioned);
    return true;
  }

  create(data: CreateCentroInput): Promise<Centro> {
    return super.create({ ...data, status: data.status ?? PENDING_CENTRO_STATUS });
  }

  protected matchesFilter(centro: Centro, filter: CentroFilter = {}): boolean {
    const { includeInactive, onlyTest, ...fields } = filter;
    return (
      (onlyTest ? isTestCentro(centro) : !hideTestRecords() || !isTestCentro(centro)) &&
      (includeInactive !== false || !isInactiveCentroStatus(centro.status)) &&
      super.matchesFilter(centro, fields)
    );
  }

  async saveLocation(
    id: string,
    expectedAddress: CentroAddress,
    location: CentroLocation,
  ): Promise<Centro> {
    const current = await this.findById(id);
    const addressMatches =
      current &&
      Object.entries(expectedAddress).every(
        ([field, value]) => (current as any)[field] === value,
      );
    if (!current || !addressMatches) {
      throw new ConflictException(
        'O centro não existe ou seu endereço foi alterado durante a atualização',
      );
    }
    return this.update(id, { location });
  }
}
