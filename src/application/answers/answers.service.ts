import { hideTestRecords } from '../../base/test-visibility.middleware';
import { isTestCentro } from '../../domain/entities/test-regional';
import { CentroRepository } from '../../domain/repositories/centro.repository';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  AnswerFilter,
  AnswerRepository,
  CreateAnswerInput,
  UpdateAnswerInput,
} from '../../domain/repositories/answer.repository';
import { Answer } from '../../domain/entities/answer';
import { ANSWER_REPOSITORY, CENTRO_REPOSITORY } from '../../domain/repositories/repository.tokens';

@Injectable()
export class AnswersAppService {
  constructor(
    @Inject(ANSWER_REPOSITORY)
    private readonly repository: AnswerRepository,
    @Inject(CENTRO_REPOSITORY) private readonly centros: CentroRepository,
  ) {}

  create(data: CreateAnswerInput): Promise<Answer> {
    return this.repository.create(data);
  }

  async findAll(filter?: AnswerFilter): Promise<Answer[]> {
    if (!hideTestRecords()) return this.repository.findAll(filter);
    const centers = await this.centros.findAll({ onlyTest: true });
    return this.repository.findAll({ ...filter, excludeCentroIds: centers.map((center) => center.id) });
  }

  async findOne(id: string): Promise<Answer> {
    const item = await this.repository.findById(id);
    if (!item) {
      throw new NotFoundException('Answer not found');
    }
    if (hideTestRecords()) {
      const centro = await this.centros.findById(item.centroId);
      if (centro && isTestCentro(centro)) throw new NotFoundException('Answer not found');
    }
    return item;
  }

  async update(id: string, data: UpdateAnswerInput): Promise<Answer> {
    return this.repository.update(id, data);
  }

  updateOrCreate(
    filter: Partial<AnswerFilter> & { id?: string },
    data: CreateAnswerInput,
  ): Promise<Answer> {
    return this.repository.updateOrCreate(filter, data);
  }

  delete(id: string): Promise<void> {
    return this.repository.delete(id);
  }

  findByCentroIds(filter: any): Promise<Answer[]> {
    return this.repository.findByCentroIds(filter);
  }
}
