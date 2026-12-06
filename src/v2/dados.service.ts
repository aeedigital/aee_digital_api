import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { CADASTRO_INFO_REPOSITORY, CENTRO_REPOSITORY, REGIONAL_REPOSITORY } from '../domain/repositories/repository.tokens';
import { V2_STORE, V2Store } from './v2.store';
import { Usuario } from '../auth/policy';

const iso = (br: string) => br.split('/').reverse().join('-');

// Entrega ao painel/planilhas do front a mesma "base" que o protótipo monta na memória; o front
// continua calculando quadros e planilhas (js/core/metricas.js e planilhas.js), o servidor só
// decide o que cada perfil pode enxergar.
@Injectable()
export class DadosService {
  constructor(
    @Inject(V2_STORE) private readonly store: V2Store,
    @Inject(CENTRO_REPOSITORY) private readonly centros: any,
    @Inject(REGIONAL_REPOSITORY) private readonly regionais: any,
    @Inject(CADASTRO_INFO_REPOSITORY) private readonly cadastroInfo: any,
  ) {}

  async base(u: Usuario, regionalId?: string) {
    if (u.perfil === 'presidente') throw new ForbiddenException('Sem permissão para o painel');
    if (u.perfil === 'coord_regional') {
      if (!u.escopo) throw new ForbiddenException('Sem regional associada');
      regionalId = u.escopo; // ignora o que o cliente pediu
    }
    const regs = (await this.regionais.findAll()).filter((r: any) => !regionalId || r.id === regionalId);
    const ids = new Set(regs.map((r: any) => r.id));
    const centros = (await this.centros.findAll())
      .filter((c: any) => !regionalId || ids.has(c.regional))
      .map((c: any) => ({
        id: c.id, nome: c.nomeCentro, apelido: c.nomeCurto, regionalId: c.regional || null, status: c.status || 'Integrada',
      }));
    const dosCentros = new Set(centros.map((c: any) => c.id));
    const entregas = (await this.store.todasEntregas()).filter((e: any) => dosCentros.has(e.centroId));
    // a situação do centro é a da última análise finalizada; sem análise, a que já estava cadastrada
    for (const c of centros) {
      const ultima = entregas.filter((e: any) => e.centroId === c.id && e.analise).sort((a: any, b: any) => b.ano - a.ano)[0];
      if (ultima) c.status = ultima.analise.situacao;
    }
    const alteracoes = (await this.store.todasAlteracoes()).filter((a: any) => dosCentros.has(a.centroId));
    const periodos = (await this.cadastroInfo.findAll())
      .map((p: any) => ({ ano: Number(iso(p.endDate).slice(0, 4)), de: iso(p.startDate), ate: iso(p.endDate) }))
      .sort((a: any, b: any) => a.ano - b.ano);
    return {
      centros,
      regionais: regs.map((r: any) => ({ id: r.id, nome: r.nomeRegional, pais: r.pais, coordenador: r.coordenadorId })),
      periodos,
      entregas,
      alteracoes,
    };
  }
}
