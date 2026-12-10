import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, Optional,
} from '@nestjs/common';
import {
  CADASTRO_INFO_REPOSITORY, CENTRO_REPOSITORY, REGIONAL_REPOSITORY, SUMMARY_REPOSITORY,
} from '../domain/repositories/repository.tokens';
import { converterTodos } from './legado/converter';
import { V2_STORE, V2Store } from './v2.store';
import { CentroBase, Entrada, executar, Periodo, regras, Saida } from './regras/regras';
import { Usuario } from '../auth/policy';

export const RELOGIO = Symbol('RELOGIO');
export type Relogio = () => string; // data de hoje, AAAA-MM-DD

export const hojeBrasil: Relogio = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

const ALTOS = ['rootmaster', 'admin', 'coord_geral'];
const iso = (br: string) => br.split('/').reverse().join('-');
const semAcento = (x: string) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

@Injectable()
export class EntregasService {
  constructor(
    @Inject(V2_STORE) private readonly store: V2Store,
    @Inject(CENTRO_REPOSITORY) private readonly centros: any,
    @Inject(REGIONAL_REPOSITORY) private readonly regionais: any,
    @Inject(CADASTRO_INFO_REPOSITORY) private readonly cadastroInfo: any,
    @Inject(RELOGIO) private readonly hoje: Relogio,
    @Optional() @Inject(SUMMARY_REPOSITORY) private readonly resumos?: any,
  ) {}

  // --- acesso -------------------------------------------------------------
  private async carregarCentro(id: string) {
    const c = await this.centros.findById(id).catch(() => null);
    if (!c) throw new NotFoundException('Centro não encontrado');
    return c;
  }

  async conferirAcesso(u: Usuario, centroId: string, escrita: 'centro' | 'admin' | 'leitura' = 'leitura') {
    const c = await this.carregarCentro(centroId);
    const alto = ALTOS.includes(u.perfil);
    const proprio = u.perfil === 'presidente' && u.escopo === centroId;
    const daRegional = u.perfil === 'coord_regional' && !!u.escopo && c.regional === u.escopo;
    if (!(alto || proprio || daRegional)) throw new ForbiddenException('Sem permissão para este centro');
    // só a administração (e o coordenador da regional) corrige direto; o centro usa o próprio fluxo
    if (escrita === 'admin' && u.perfil === 'presidente') throw new ForbiddenException('Sem permissão para editar direto');
    if (escrita === 'centro' && !(proprio || alto)) throw new ForbiddenException('O cadastro é preenchido pelo próprio centro');
    return c;
  }

  // --- montagem do estado das regras ----------------------------------------
  private async periodos(): Promise<Periodo[]> {
    const ativo = await this.cadastroInfo.findActive();
    if (!ativo) return [];
    const de = iso(ativo.startDate);
    const ano = Number(iso(ativo.endDate).slice(0, 4));
    // o cadastro fica aberto o ano todo (pedido do teste com usuários): atualizar vale até 31/12
    return [{ ano, de, ate: ano + '-12-31' }];
  }

  // o que o centro entregou no formulário antigo (só leitura) conta como entrega do ano; o do sistema novo prevalece
  private async entregasComLegado(centro: any, regs: any[]) {
    const proprias = await this.store.entregasDoCentro(centro.id);
    if (!this.resumos) return proprias;
    const antigos = await this.resumos.findByCentroIds({ centroIds: [centro.id] });
    if (!antigos.length) return proprias;
    const periodos = (await this.cadastroInfo.findAll())
      .map((p: any) => ({ ano: Number(iso(p.endDate).slice(0, 4)), de: iso(p.startDate), ate: iso(p.endDate) }));
    const regionalPorNome = new Map<string, string>(regs.map((r: any) => [semAcento(r.nomeRegional), r.id]));
    const { entregas } = converterTodos(antigos, { regionalPorNome, periodos });
    const tem = new Set(proprias.map((e: any) => e.ano));
    return [...proprias, ...entregas.filter((e: any) => !tem.has(e.ano))];
  }

  private async entrada(centro: any, extra: Partial<Entrada> = {}): Promise<Entrada> {
    const regs = await this.regionais.findAll();
    const base: CentroBase = {
      id: centro.id,
      nome: centro.nomeCentro,
      apelido: centro.nomeCurto,
      regionalId: centro.regional || null,
      status: centro.status || 'Integrada',
    };
    return {
      centro: base,
      regionais: regs.map((r: any) => ({ id: r.id, pais: r.pais })),
      periodos: await this.periodos(),
      entregas: await this.entregasComLegado(centro, regs),
      rascunho: (await this.store.rascunhoDoCentro(centro.id)) || undefined,
      ...extra,
    };
  }

  private async gravar(centro: any, saida: Saida<any>, porUsuarioId?: string) {
    for (const e of saida.entregas) await this.store.salvarEntrega(e);
    if (saida.rascunho) await this.store.salvarRascunho(centro.id, saida.rascunho);
    else await this.store.apagarRascunho(centro.id);
    if (saida.alteracoes.length) {
      await this.store.adicionarAlteracoes(saida.alteracoes.map((a: any) => ({ ...a, porUsuarioId })));
    }
    const c = saida.centro;
    // a regional só muda se a nova existir; um id solto nas respostas nunca vira cadastro
    const regionalExiste = !!c.regionalId && !!(await this.regionais.findById(c.regionalId).catch(() => null));
    const regional = regionalExiste ? c.regionalId : centro.regional;
    if (c.nome !== centro.nomeCentro || c.apelido !== centro.nomeCurto || (regional || '') !== (centro.regional || '')) {
      await this.centros.update(centro.id, { nomeCentro: c.nome, nomeCurto: c.apelido, regional });
    }
  }

  // --- casos de uso -------------------------------------------------------
  async revisao(u: Usuario, centroId: string) {
    const centro = await this.conferirAcesso(u, centroId);
    const entrada = await this.entrada(centro);
    const s = executar(entrada, (A, e) => A.revisao.abrir(e, centro.id, this.hoje()));
    // tudo o que o front precisa para desenhar a revisão sem outras chamadas
    const nomes = await this.regionais.findAll();
    return {
      ...s.resultado,
      contexto: {
        centro: entrada.centro,
        regionais: nomes.map((r: any) => ({ id: r.id, nome: r.nomeRegional, pais: r.pais })),
        periodos: entrada.periodos,
        entregas: entrada.entregas,
      },
    };
  }

  async guardarEtapa(u: Usuario, centroId: string, grupoId: string, respostas: any, confirmar: boolean) {
    const centro = await this.conferirAcesso(u, centroId, 'centro');
    const s = executar(await this.entrada(centro), (A, e) => {
      if (!A.grupo(grupoId)) return { ok: false, naoExiste: true };
      if (!confirmar) { A.revisao.guardarDigitacao(e, centro.id, grupoId, respostas, this.hoje()); return { ok: true, erros: {} }; }
      return A.revisao.confirmar(e, centro.id, grupoId, respostas, this.hoje());
    });
    if (s.resultado.naoExiste) throw new NotFoundException('Etapa inexistente');
    if (s.resultado.ok) await this.gravar(centro, s, u.sub);
    return s.resultado;
  }

  async entregar(u: Usuario, centroId: string) {
    const centro = await this.conferirAcesso(u, centroId, 'centro');
    const s = executar(await this.entrada(centro), (A, e) => {
      const antes = A.revisao.abrir(e, centro.id, this.hoje());
      if (antes.situacao === 'finalizada') return { jaEntregue: true };
      return { ...A.revisao.finalizar(e, centro.id, this.hoje()), situacao: antes.situacao };
    });
    if (s.resultado.jaEntregue) throw new ConflictException('O cadastro deste ano já foi entregue; use "atualizar"');
    if (s.resultado.ok) await this.gravar(centro, s, u.sub);
    return { ok: s.resultado.ok, faltando: s.resultado.faltando };
  }

  async atualizar(u: Usuario, centroId: string) {
    const centro = await this.conferirAcesso(u, centroId, 'centro');
    const s = executar(await this.entrada(centro), (A, e) => A.revisao.atualizar(e, centro.id, this.hoje()));
    if (!s.resultado.ok) throw new ConflictException('Só é possível atualizar um cadastro já entregue');
    await this.gravar(centro, s, u.sub);
    return s.resultado;
  }

  async descartarAtualizacao(u: Usuario, centroId: string) {
    const centro = await this.conferirAcesso(u, centroId, 'centro');
    const r = await this.store.rascunhoDoCentro(centro.id);
    if (r?.atualizacao) await this.store.apagarRascunho(centro.id);
    return { ok: true };
  }

  async editarComoAdmin(u: Usuario, centroId: string, topicoId: string, resposta: any) {
    const centro = await this.conferirAcesso(u, centroId, 'admin');
    const s = executar(await this.entrada(centro), (A, e) => {
      if (!A.topico(topicoId)) return { ok: false, naoExiste: true };
      return A.editarComoAdmin(e, centro.id, topicoId, resposta, this.hoje());
    });
    if (s.resultado.naoExiste) throw new BadRequestException('Tópico inexistente');
    if (s.resultado.ok) await this.gravar(centro, s, u.sub);
    return s.resultado;
  }

  // análise do coordenador regional (ou da administração) sobre a entrega do ano
  async analisar(u: Usuario, centroId: string, situacao: string, frequente: string, ano?: number) {
    const centro = await this.conferirAcesso(u, centroId, 'admin');
    const opcoes = regras().OPCOES_COORDENADOR;
    if (!opcoes.situacao.includes(situacao) || !opcoes.frequente.includes(frequente)) {
      throw new BadRequestException('Situação ou frequência inválida');
    }
    const entregas = await this.entregasComLegado(centro, await this.regionais.findAll());
    const periodos = await this.periodos();
    const alvoAno = ano ?? periodos[periodos.length - 1]?.ano;
    const alvo = entregas.find((e) => e.ano === alvoAno);
    if (!alvo) throw new NotFoundException('Este centro ainda não entregou o cadastro');
    if (alvo.analise) throw new ConflictException('A análise deste cadastro já foi finalizada');
    alvo.analise = { situacao, frequente, finalizadaEm: this.hoje(), porUsuarioId: u.sub };
    await this.store.salvarEntrega(alvo);
    return { ok: true, analise: alvo.analise };
  }

  async alteracoes(u: Usuario, centroId: string) {
    await this.conferirAcesso(u, centroId);
    return this.store.alteracoesDoCentro(centroId);
  }

  async entregas(u: Usuario, centroId: string) {
    const centro = await this.conferirAcesso(u, centroId);
    return (await this.entregasComLegado(centro, await this.regionais.findAll())).sort((a: any, b: any) => b.ano - a.ano);
  }
}
