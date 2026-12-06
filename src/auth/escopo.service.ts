import { Inject, Injectable } from '@nestjs/common';
import {
  ANSWER_REPOSITORY, CENTRO_REPOSITORY, PASS_REPOSITORY, SUMMARY_REPOSITORY,
} from '../domain/repositories/repository.tokens';
import { Resolvedores } from './policy';

@Injectable()
export class EscopoService implements Resolvedores {
  constructor(
    @Inject(CENTRO_REPOSITORY) private readonly centros: any,
    @Inject(ANSWER_REPOSITORY) private readonly answers: any,
    @Inject(SUMMARY_REPOSITORY) private readonly summaries: any,
    @Inject(PASS_REPOSITORY) private readonly passes: any,
  ) {}

  private async seguro<T>(f: () => Promise<T | null | undefined>): Promise<T | undefined> {
    try { return (await f()) ?? undefined; } catch { return undefined; }
  }

  async regionalDoCentro(centroId: string) {
    const c = await this.seguro(() => this.centros.findById(centroId));
    return c?.regional;
  }
  async centroDaResposta(id: string) {
    const a = await this.seguro(() => this.answers.findById(id));
    return a?.centroId;
  }
  async centroDoSummary(id: string) {
    const s = await this.seguro(() => this.summaries.findById(id));
    return s?.centroId;
  }
  async centroDoPass(id: string) {
    const p = await this.seguro(() => this.passes.findById(id));
    return p?.scopeId;
  }
}
