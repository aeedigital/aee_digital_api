import { ForbiddenException, Inject, Injectable, Optional } from '@nestjs/common';
import { CADASTRO_INFO_REPOSITORY, CENTRO_REPOSITORY, REGIONAL_REPOSITORY, SUMMARY_REPOSITORY } from '../domain/repositories/repository.tokens';
import { V2_STORE, V2Store } from './v2.store';
import { Usuario } from '../auth/policy';
import { converterTodos } from './legado/converter';

const semAcento = (x: string) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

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
    @Optional() @Inject(SUMMARY_REPOSITORY) private readonly resumos?: any,
  ) {}

  async base(u: Usuario, regionalId?: string) {
    if (u.perfil === 'presidente') throw new ForbiddenException('Sem permissão para o painel');
    if (u.perfil === 'coord_regional') {
      if (!u.escopo) throw new ForbiddenException('Sem regional associada');
      regionalId = u.escopo; // ignora o que o cliente pediu
    }
    const todasRegs = await this.regionais.findAll();
    const existentes = new Set(todasRegs.map((r: any) => r.id));
    const regs = todasRegs.filter((r: any) => !regionalId || r.id === regionalId);
    const ids = new Set(regs.map((r: any) => r.id));
    // dados reais têm centros sem regional ou com valor em branco, e o status "Encerrada" (o painel chama de "Inativa")
    const STATUS_ATIVOS = ['Integrada', 'Inscrita', 'Pendente'];
    const centros = (await this.centros.findAll())
      .filter((c: any) => !regionalId || ids.has(c.regional))
      .map((c: any) => ({
        id: c.id, nome: c.nomeCentro, apelido: c.nomeCurto,
        regionalId: existentes.has(c.regional) ? c.regional : null,
        status: !c.status ? 'Integrada' : STATUS_ATIVOS.includes(c.status) ? c.status : 'Inativa',
      }));
    const dosCentros = new Set(centros.map((c: any) => c.id));
    const periodos = (await this.cadastroInfo.findAll())
      .map((p: any) => ({ ano: Number(iso(p.endDate).slice(0, 4)), de: iso(p.startDate), ate: iso(p.endDate) }))
      .sort((a: any, b: any) => a.ano - b.ano);
    // o cadastro fica aberto o ano todo (igual a EntregasService.periodos): o painel conta o que chegou até 31/12
    const periodosPainel = periodos.map((p: any) => ({ ...p, ate: p.ano + '-12-31' }));
    const entregas = (await this.store.todasEntregas()).filter((e: any) => dosCentros.has(e.centroId));
    // o que foi entregue no sistema antigo entra só na leitura (nada é gravado); o que já existe no novo prevalece
    if (this.resumos) {
      const antigos = await this.resumos.findByCentroIds({ centroIds: [...dosCentros] });
      const regionalPorNome = new Map<string, string>(regs.map((r: any) => [semAcento(r.nomeRegional), r.id]));
      const { entregas: legadas } = converterTodos(antigos, { regionalPorNome, periodos });
      const tem = new Set(entregas.map((e: any) => e.centroId + ':' + e.ano));
      for (const e of legadas) if (!tem.has(e.centroId + ':' + e.ano)) entregas.push(e as any);
    }
    // a situação do centro é a da última análise finalizada; sem análise, a que já estava cadastrada
    for (const c of centros) {
      const ultima = entregas.filter((e: any) => e.centroId === c.id && e.analise).sort((a: any, b: any) => b.ano - a.ano)[0];
      if (ultima) c.status = ultima.analise.situacao;
    }
    const alteracoes = (await this.store.todasAlteracoes()).filter((a: any) => dosCentros.has(a.centroId));
    return {
      centros,
      regionais: regs.map((r: any) => ({ id: r.id, nome: r.nomeRegional, pais: r.pais, coordenador: r.coordenadorId })),
      periodos: periodosPainel,
      entregas,
      alteracoes,
    };
  }
}
