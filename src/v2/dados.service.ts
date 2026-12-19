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
const SEM_REGIONAL = 'sem-regional';
const STATUS_ATIVOS = ['Integrada', 'Inscrita', 'Pendente'];

// o histórico do formulário antigo só é lido, nunca muda: guardá-lo por alguns minutos poupa o banco
const ttlMs = () => {
  const n = Number(process.env.V2_CACHE_TTL_S);
  return (Number.isFinite(n) && n >= 0 ? n : 300) * 1000;
};

// a situação do centro é a da última análise finalizada; sem análise, a que já estava cadastrada
function aplicarSituacoes(centros: any[], entregas: any[]) {
  for (const c of centros) {
    const ultima = entregas.filter((e: any) => e.centroId === c.id && e.analise).sort((a: any, b: any) => b.ano - a.ano)[0];
    if (ultima) c.status = ultima.analise.situacao;
  }
}

// Entrega ao painel/planilhas do front a mesma "base" que o protótipo monta na memória; o front
// continua calculando quadros e planilhas (js/core/metricas.js e planilhas.js), o servidor só
// decide o que cada perfil pode enxergar.
// A base sai em duas partes para a resposta nunca estourar o tempo da Lambda: `leve` (centros, regionais,
// períodos, entregas do sistema novo) e `legado`, o histórico do formulário antigo, uma regional por vez.
@Injectable()
export class DadosService {
  private readonly cacheLegado = new Map<string, { em: number; entregas: any[] }>();

  constructor(
    @Inject(V2_STORE) private readonly store: V2Store,
    @Inject(CENTRO_REPOSITORY) private readonly centros: any,
    @Inject(REGIONAL_REPOSITORY) private readonly regionais: any,
    @Inject(CADASTRO_INFO_REPOSITORY) private readonly cadastroInfo: any,
    @Optional() @Inject(SUMMARY_REPOSITORY) private readonly resumos?: any,
  ) {}

  private autorizar(u: Usuario, regionalId?: string): string | undefined {
    if (u.perfil === 'presidente') throw new ForbiddenException('Sem permissão para o painel');
    if (u.perfil === 'coord_regional') {
      if (!u.escopo) throw new ForbiddenException('Sem regional associada');
      return u.escopo; // ignora o que o cliente pediu
    }
    return regionalId;
  }

  private async preparar(regionalId?: string) {
    const todasRegs = await this.regionais.findAll();
    const existentes = new Set(todasRegs.map((r: any) => r.id));
    const regs = todasRegs.filter((r: any) => !regionalId || r.id === regionalId);
    const ids = new Set(regs.map((r: any) => r.id));
    // dados reais têm centros sem regional ou com valor em branco, e o status "Encerrada" (o painel chama de "Inativa")
    const centros = (await this.centros.findAll())
      .filter((c: any) => !regionalId || ids.has(c.regional))
      .map((c: any) => ({
        id: c.id, nome: c.nomeCentro, apelido: c.nomeCurto,
        regionalId: existentes.has(c.regional) ? c.regional : null,
        status: !c.status ? 'Integrada' : STATUS_ATIVOS.includes(c.status) ? c.status : 'Inativa',
      }));
    const periodos = (await this.cadastroInfo.findAll())
      .map((p: any) => ({ ano: Number(iso(p.endDate).slice(0, 4)), de: iso(p.startDate), ate: iso(p.endDate) }))
      .sort((a: any, b: any) => a.ano - b.ano);
    return { todasRegs, regs, centros, periodos };
  }

  // o cadastro fica aberto o ano todo (igual a EntregasService.periodos): o painel conta o que chegou até 31/12
  private periodosPainel = (periodos: any[]) => periodos.map((p: any) => ({ ...p, ate: p.ano + '-12-31' }));

  /** Parte rápida da base. `partes` lista o que ainda falta buscar em `legado`. */
  async leve(u: Usuario, regionalPedida?: string) {
    const regionalId = this.autorizar(u, regionalPedida);
    const { regs, centros, periodos } = await this.preparar(regionalId);
    const dosCentros = new Set(centros.map((c: any) => c.id));
    const entregas = (await this.store.todasEntregas()).filter((e: any) => dosCentros.has(e.centroId));
    aplicarSituacoes(centros, entregas);
    const alteracoes = (await this.store.todasAlteracoes()).filter((a: any) => dosCentros.has(a.centroId));
    const partes = this.resumos
      ? [...regs.map((r: any) => r.id), ...(centros.some((c: any) => !c.regionalId) ? [SEM_REGIONAL] : [])]
          .filter((p) => p === SEM_REGIONAL || centros.some((c: any) => c.regionalId === p))
      : [];
    return {
      centros,
      regionais: regs.map((r: any) => ({ id: r.id, nome: r.nomeRegional, pais: r.pais, coordenador: r.coordenadorId })),
      periodos: this.periodosPainel(periodos),
      entregas,
      alteracoes,
      partes,
    };
  }

  /** Entregas do formulário antigo (só leitura) dos centros de uma regional, ou dos sem regional. */
  async legado(u: Usuario, parte: string) {
    const regionalId = this.autorizar(u, parte === SEM_REGIONAL ? undefined : parte);
    if (u.perfil === 'coord_regional') parte = regionalId as string;
    if (!this.resumos) return { parte, entregas: [] };
    const chave = parte;
    const guardado = this.cacheLegado.get(chave);
    if (guardado && Date.now() - guardado.em < ttlMs()) return { parte, entregas: guardado.entregas };

    const { todasRegs, centros, periodos } = await this.preparar(undefined);
    const doGrupo = centros.filter((c: any) => (parte === SEM_REGIONAL ? !c.regionalId : c.regionalId === parte));
    let entregas: any[] = [];
    if (doGrupo.length) {
      const antigos = await this.resumos.findByCentroIds({ centroIds: doGrupo.map((c: any) => c.id) });
      const regionalPorNome = new Map<string, string>(todasRegs.map((r: any) => [semAcento(r.nomeRegional), r.id]));
      entregas = converterTodos(antigos, { regionalPorNome, periodos }).entregas as any[];
    }
    if (ttlMs() > 0) this.cacheLegado.set(chave, { em: Date.now(), entregas });
    return { parte, entregas };
  }

  /** Base completa numa resposta só (mantida para quem não carrega em partes; pode ser lenta com dados reais). */
  async base(u: Usuario, regionalPedida?: string) {
    const leve = await this.leve(u, regionalPedida);
    const entregas = [...leve.entregas];
    const tem = new Set(entregas.map((e: any) => e.centroId + ':' + e.ano));
    const partes = await Promise.all(leve.partes.map((p) => this.legado(u, p)));
    for (const { entregas: legadas } of partes) {
      for (const e of legadas) if (!tem.has(e.centroId + ':' + e.ano)) entregas.push(e);
    }
    aplicarSituacoes(leve.centros, entregas);
    const { partes: _, ...resto } = leve;
    return { ...resto, entregas };
  }
}
