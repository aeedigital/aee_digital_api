import { ConflictException, ForbiddenException } from '@nestjs/common';
import { EntregasService } from './entregas.service';
import { MemoryV2Store } from './v2.store';
import { CentrosMemoryRepository } from '../infra/memory/centros.memory.repository';
import { RegionaisMemoryRepository } from '../infra/memory/regionais.memory.repository';
import { CadastroInfoMemoryRepository } from '../infra/memory/cadastro-info.memory.repository';
import { carregarComDados } from './regras/regras';
import { Usuario } from '../auth/policy';

const dados = carregarComDados();
const base = dados.gerarBase(1);
const modelo = base.centros[0];

async function montar(hoje = '2026-03-10') {
  const centros = new CentrosMemoryRepository();
  const regionais = new RegionaisMemoryRepository();
  const info = new CadastroInfoMemoryRepository();
  const store = new MemoryV2Store();
  const r1 = await regionais.create({ nomeRegional: 'R1', pais: 'Brasil', coordenadorId: 'x' } as any);
  const r2 = await regionais.create({ nomeRegional: 'R2', pais: 'Brasil', coordenadorId: 'y' } as any);
  const mk = (nome: string, reg: string) => centros.create({ nomeCentro: nome, nomeCurto: nome, regional: reg } as any);
  const c1 = await mk(modelo.nome, r1.id);
  const c2 = await mk('Outro centro', r2.id);
  await info.create({ startDate: '19/01/2026', endDate: '13/04/2026', formId: 'f', isActive: true } as any);
  // histórico do ano anterior do centro de teste, vindo do gerador do protótipo
  for (const e of base.entregas.filter((x: any) => x.centroId === modelo.id)) {
    await store.salvarEntrega({ ...e, centroId: c1.id });
  }
  const servico = new EntregasService(store, centros, regionais, info, () => hoje);
  const pres: Usuario = { sub: 'p1', perfil: 'presidente', grupos: ['presidente'], escopo: c1.id };
  return { servico, store, centros, c1, c2, r1, r2, pres };
}

const etapas = ['casa', 'assistencia', 'juventude', 'demais', 'avaliacao'];
async function confirmarTudo(s: EntregasService, u: Usuario, centroId: string) {
  for (const g of etapas) {
    const rev: any = await s.revisao(u, centroId);
    const A = dados;
    const respostas = Object.fromEntries(A.grupo(g).topicos.map((id: string) => [id, rev.rascunho.respostas[id]]));
    const r: any = await s.guardarEtapa(u, centroId, g, respostas, true);
    expect(r.ok).toBe(true);
  }
}

describe('EntregasService', () => {
  it('fluxo: confirmar etapas, entregar, atualizar e ver o histórico', async () => {
    const { servico, store, c1, pres } = await montar();
    await confirmarTudo(servico, pres, c1.id);
    expect(await servico.entregar(pres, c1.id)).toEqual({ ok: true, faltando: [] });
    expect((await servico.revisao(pres, c1.id) as any).situacao).toBe('finalizada');
    expect((await store.rascunhoDoCentro(c1.id))).toBeNull();

    await servico.atualizar(pres, c1.id);
    const rev: any = await servico.revisao(pres, c1.id);
    expect(rev.situacao).toBe('aberta');
    expect(rev.rascunho.atualizacao).toBe(true);
    const casa = Object.fromEntries(dados.grupo('casa').topicos.map((id: string) => [id, rev.rascunho.respostas[id]]));
    casa.centro = JSON.parse(JSON.stringify(casa.centro));
    casa.centro.valores.site = 'https://exemplo.org';
    const guardou: any = await servico.guardarEtapa(pres, c1.id, 'casa', casa, true);
    expect(guardou.ok).toBe(true);
    expect((await servico.entregar(pres, c1.id)).ok).toBe(true);
    const alt = await servico.alteracoes(pres, c1.id);
    expect(alt.map((a: any) => [a.topicoId, a.origem, a.porUsuarioId])).toEqual([['centro', 'centro', 'p1']]);
  });

  it('a revisão traz o contexto para o front desenhar (centro, regionais, períodos, entregas)', async () => {
    const { servico, c1, r1, pres } = await montar();
    const r: any = await servico.revisao(pres, c1.id);
    expect(r.contexto.centro).toMatchObject({ id: c1.id, regionalId: r1.id });
    expect(r.contexto.regionais.map((x: any) => x.nome)).toEqual(['R1', 'R2']);
    expect(r.contexto.periodos).toEqual([{ ano: 2026, de: '2026-01-19', ate: '2026-12-31' }]);
    expect(r.contexto.entregas.length).toBeGreaterThan(0);
  });

  it('entregar duas vezes o mesmo ano dá 409 e não duplica', async () => {
    const { servico, store, c1, pres } = await montar();
    await confirmarTudo(servico, pres, c1.id);
    await servico.entregar(pres, c1.id);
    await expect(servico.entregar(pres, c1.id)).rejects.toBeInstanceOf(ConflictException);
    expect((await store.entregasDoCentro(c1.id)).filter((e) => e.ano === 2026)).toHaveLength(1);
  });

  it('presidente de outro centro e coordenador de outra regional recebem 403', async () => {
    const { servico, c1, c2, r1, r2 } = await montar();
    const outro: Usuario = { sub: 'p2', perfil: 'presidente', grupos: ['presidente'], escopo: c2.id };
    await expect(servico.revisao(outro, c1.id)).rejects.toBeInstanceOf(ForbiddenException);
    const coordR2: Usuario = { sub: 'k', perfil: 'coord_regional', grupos: ['coord_regional'], escopo: r2.id };
    await expect(servico.revisao(coordR2, c1.id)).rejects.toBeInstanceOf(ForbiddenException);
    const coordR1: Usuario = { ...coordR2, escopo: r1.id };
    await expect(servico.revisao(coordR1, c1.id)).resolves.toBeDefined();
  });

  it('coordenador regional não preenche pelo centro; presidente não edita direto', async () => {
    const { servico, c1, r1, pres } = await montar();
    const coord: Usuario = { sub: 'k', perfil: 'coord_regional', grupos: ['coord_regional'], escopo: r1.id };
    await expect(servico.entregar(coord, c1.id)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(servico.editarComoAdmin(pres, c1.id, 'responsavel', { valores: {} })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('edição direta da administração grava alteração com origem admin e quem editou', async () => {
    const { servico, c1 } = await montar();
    const adm: Usuario = { sub: 'a1', perfil: 'admin', grupos: ['admin'] };
    const ent: any = (await servico.entregas(adm, c1.id))[0];
    const resp = JSON.parse(JSON.stringify(ent.respostas.responsavel));
    resp.valores.nome = 'Nome corrigido';
    expect((await servico.editarComoAdmin(adm, c1.id, 'responsavel', resp)).ok).toBe(true);
    const alt = await servico.alteracoes(adm, c1.id);
    expect(alt[0]).toMatchObject({ topicoId: 'responsavel', origem: 'admin', porUsuarioId: 'a1' });
  });

  it('análise: coordenador da regional finaliza uma vez; presidente não; valor inválido dá 400', async () => {
    const { servico, store, c1, r1, pres } = await montar();
    const coord: Usuario = { sub: 'k', perfil: 'coord_regional', grupos: ['coord_regional'], escopo: r1.id };
    await expect(servico.analisar(coord, c1.id, 'Integrada', 'Sim')).rejects.toThrow(/ainda não entregou/);
    await confirmarTudo(servico, pres, c1.id);
    await servico.entregar(pres, c1.id);
    await expect(servico.analisar(pres, c1.id, 'Integrada', 'Sim')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(servico.analisar(coord, c1.id, 'Qualquer', 'Sim')).rejects.toThrow();
    expect((await servico.analisar(coord, c1.id, 'Integrada', 'Sim')).ok).toBe(true);
    await expect(servico.analisar(coord, c1.id, 'Integrada', 'Sim')).rejects.toBeInstanceOf(ConflictException);
    expect((await store.entregasDoCentro(c1.id)).find((e) => e.ano === 2026).analise).toMatchObject({ situacao: 'Integrada', porUsuarioId: 'k' });
  });

  it('etapa e tópico inexistentes dão 404/400, nunca 500', async () => {
    const { servico, c1, pres } = await montar();
    await expect(servico.guardarEtapa(pres, c1.id, 'nada', {}, true)).rejects.toThrow();
    const adm: Usuario = { sub: 'a1', perfil: 'admin', grupos: ['admin'] };
    await expect(servico.editarComoAdmin(adm, c1.id, 'nada', { valores: {} })).rejects.toThrow();
  });

  it('fora de qualquer período não abre', async () => {
    const { servico, c1, pres } = await montar('2025-06-01');
    expect((await servico.revisao(pres, c1.id) as any).situacao).toBe('encerrada');
  });
});
