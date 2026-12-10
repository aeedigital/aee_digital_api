import { ConflictException, Injectable } from '@nestjs/common';
import { Centro, CentroLocation, PENDING_CENTRO_STATUS } from '../../domain/entities/centro';
import {
  CentroAddress,
  CentroFilter,
  CentroRepository,
  CreateCentroInput,
  UpdateCentroInput,
} from '../../domain/repositories/centro.repository';
import { isInactiveCentroStatus } from '../../domain/entities/centro-status';
import { BaseMemoryRepository } from './base.memory.repository';

@Injectable()
export class CentrosMemoryRepository
  extends BaseMemoryRepository<Centro, CreateCentroInput, UpdateCentroInput, CentroFilter>
  implements CentroRepository
{
  create(data: CreateCentroInput): Promise<Centro> {
    return super.create({ ...data, status: data.status ?? PENDING_CENTRO_STATUS });
  }

  protected matchesFilter(centro: Centro, filter: CentroFilter = {}): boolean {
    const { includeInactive, ...fields } = filter;
    return (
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
