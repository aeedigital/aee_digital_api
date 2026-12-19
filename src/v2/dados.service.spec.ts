import { ForbiddenException } from '@nestjs/common';
import { DadosService } from './dados.service';
import { MemoryV2Store } from './v2.store';
import { CentrosMemoryRepository } from '../infra/memory/centros.memory.repository';
import { RegionaisMemoryRepository } from '../infra/memory/regionais.memory.repository';
import { CadastroInfoMemoryRepository } from '../infra/memory/cadastro-info.memory.repository';

async function montar() {
  const centros = new CentrosMemoryRepository();
  const regionais = new RegionaisMemoryRepository();
  const info = new CadastroInfoMemoryRepository();
  const store = new MemoryV2Store();
  const r1 = await regionais.create({ nomeRegional: 'R1', pais: 'Brasil', coordenadorId: 'x' } as any);
  const r2 = await regionais.create({ nomeRegional: 'R2', pais: 'Brasil', coordenadorId: 'y' } as any);
  const c1 = await centros.create({ nomeCentro: 'A', nomeCurto: 'A', regional: r1.id } as any);
  const c2 = await centros.create({ nomeCentro: 'B', nomeCurto: 'B', regional: r2.id } as any);
  await info.create({ startDate: '19/01/2026', endDate: '13/04/2026', formId: 'f', isActive: true } as any);
  for (const c of [c1, c2]) await store.salvarEntrega({ centroId: c.id, ano: 2026, entregueEm: '2026-02-01', respostas: {} });
  return { dados: new DadosService(store, centros, regionais, info), store, centros, regionais, info, r1, r2, c1, c2 };
}

describe('DadosService', () => {
  it('administração vê tudo e pode filtrar por regional', async () => {
    const { dados, r1 } = await montar();
    const adm: any = { sub: 'a', perfil: 'admin', grupos: ['admin'] };
    expect((await dados.base(adm)).centros).toHaveLength(2);
    const so1 = await dados.base(adm, r1.id);
    expect(so1.centros).toHaveLength(1);
    expect(so1.entregas).toHaveLength(1);
  });
  it('coordenador regional só recebe a própria regional, mesmo pedindo outra', async () => {
    const { dados, r1, r2 } = await montar();
    const k: any = { sub: 'k', perfil: 'coord_regional', grupos: ['coord_regional'], escopo: r1.id };
    const b = await dados.base(k, r2.id);
    expect(b.regionais.map((r: any) => r.id)).toEqual([r1.id]);
    expect(b.centros).toHaveLength(1);
  });
  it('as alterações vêm só dos centros que a pessoa enxerga', async () => {
    const { dados, store, r1, c1, c2 } = await montar();
    await store.adicionarAlteracoes([{ centroId: c1.id, topicoId: 'centro', em: '2026-03-01', antes: {}, depois: {}, origem: 'admin' },
      { centroId: c2.id, topicoId: 'centro', em: '2026-03-01', antes: {}, depois: {}, origem: 'admin' }]);
    const k: any = { sub: 'k', perfil: 'coord_regional', grupos: ['coord_regional'], escopo: r1.id };
    expect((await dados.base(k)).alteracoes.map((a: any) => a.centroId)).toEqual([c1.id]);
  });

  it('presidente não acessa o painel; períodos vêm em ISO', async () => {
    const { dados } = await montar();
    await expect(dados.base({ sub: 'p', perfil: 'presidente', grupos: [], escopo: 'c' } as any)).rejects.toBeInstanceOf(ForbiddenException);
    const adm: any = { sub: 'a', perfil: 'admin', grupos: ['admin'] };
    expect((await dados.base(adm)).periodos).toEqual([{ ano: 2026, de: '2026-01-19', ate: '2026-12-31' }]);
  });

  it('entregas do sistema antigo entram na leitura, sem duplicar o que o novo já tem', async () => {
    const { store, centros, regionais, info, c1, c2 } = await montar();
    const quiz = (category: string, pares: [string, string][]) => ({
      quizKey: category, category, order: 0,
      groups: [{ groupKey: category, isMultiple: false, order: 0,
        questions: pares.map(([label], i) => ({ questionId: category + i, label, answerType: 'String', isRequired: false, presetValues: [], order: i })),
        occurrences: [{ occurrenceId: 'o', order: 0, answers: pares.map(([, v], i) => ({ questionId: category + i, rawValue: v, displayValue: v })) }] }],
    });
    const antigo = (centroId: string, criado: string) => ({
      id: 'r' + centroId, centroId, formId: 'f', questions: [], createdAt: new Date(criado),
      formSnapshot: { id: 'f', name: 'x', version: 5, pages: [{ pageKey: 'p', pageName: 'p', order: 0, quizzes: [quiz('CENTRO ESPÍRITA', [['Regional', 'R1']])] }] },
    });
    const resumos = { findByCentroIds: async ({ centroIds }: any) => [antigo(c1.id, '2026-03-01T00:00:00Z'), antigo(c2.id, '2025-02-01T00:00:00Z')].filter((r) => centroIds.includes(r.centroId)) };
    const dados = new DadosService(store, centros, regionais, info, resumos);
    const adm: any = { sub: 'a', perfil: 'admin', grupos: ['admin'] };
    const b = await dados.base(adm);
    // c1 e c2 já têm 2026 no sistema novo (montar); só o 2025 do c2 vem do antigo
    expect(b.entregas.map((e: any) => [e.centroId, e.ano, !!e.legado]).sort()).toEqual([[c1.id, 2026, false], [c2.id, 2025, true], [c2.id, 2026, false]].sort());
  });

  describe('em partes (para não estourar o tempo da Lambda)', () => {
    const quiz = (category: string, pares: [string, string][]) => ({
      quizKey: category, category, order: 0,
      groups: [{ groupKey: category, isMultiple: false, order: 0,
        questions: pares.map(([label], i) => ({ questionId: category + i, label, answerType: 'String', isRequired: false, presetValues: [], order: i })),
        occurrences: [{ occurrenceId: 'o', order: 0, answers: pares.map(([, v], i) => ({ questionId: category + i, rawValue: v, displayValue: v })) }] }],
    });
    const antigo = (centroId: string, criado: string) => ({
      id: 'r' + centroId + criado, centroId, formId: 'f', questions: [], createdAt: new Date(criado),
      formSnapshot: { id: 'f', name: 'x', version: 5, pages: [{ pageKey: 'p', pageName: 'p', order: 0, quizzes: [quiz('CENTRO ESPÍRITA', [['Regional', 'R1']])] }] },
    });
    const adm: any = { sub: 'a', perfil: 'admin', grupos: ['admin'] };

    async function comResumos() {
      const m = await montar();
      const chamadas: string[][] = [];
      const resumos = {
        findByCentroIds: async ({ centroIds }: any) => {
          chamadas.push(centroIds);
          return centroIds.map((id: string) => antigo(id, '2025-02-01T00:00:00Z'));
        },
      };
      return { ...m, chamadas, dados: new DadosService(m.store, m.centros, m.regionais, m.info, resumos) };
    }

    it('leve não lê o histórico antigo e lista as partes a buscar', async () => {
      const { dados, chamadas, r1, r2 } = await comResumos();
      const l = await dados.leve(adm);
      expect(chamadas).toHaveLength(0);
      expect(l.partes.sort()).toEqual([r1.id, r2.id].sort());
      expect(l.entregas.every((e: any) => !e.legado)).toBe(true);
    });

    it('legado lê só os centros da regional pedida', async () => {
      const { dados, chamadas, r1, c1 } = await comResumos();
      const r = await dados.legado(adm, r1.id);
      expect(chamadas).toEqual([[c1.id]]);
      expect(r.entregas.map((e: any) => [e.centroId, e.ano])).toEqual([[c1.id, 2025]]);
    });

    it('o resultado do histórico fica guardado e a segunda chamada não vai ao banco', async () => {
      const { dados, chamadas, r1 } = await comResumos();
      await dados.legado(adm, r1.id);
      await dados.legado(adm, r1.id);
      expect(chamadas).toHaveLength(1);
    });

    it('sem regional: centros com regional inexistente viram a parte "sem-regional"', async () => {
      const { dados, centros, chamadas } = await comResumos();
      const solto = await centros.create({ nomeCentro: 'Solto', nomeCurto: 'S', regional: 'nao-existe' } as any);
      const l = await dados.leve(adm);
      expect(l.partes).toContain('sem-regional');
      await dados.legado(adm, 'sem-regional');
      expect(chamadas.at(-1)).toEqual([solto.id]);
    });

    it('coordenador regional recebe só a própria parte, mesmo pedindo outra', async () => {
      const { dados, chamadas, r1, r2, c1 } = await comResumos();
      const k: any = { sub: 'k', perfil: 'coord_regional', grupos: ['coord_regional'], escopo: r1.id };
      expect((await dados.leve(k, r2.id)).partes).toEqual([r1.id]);
      await dados.legado(k, r2.id);
      expect(chamadas).toEqual([[c1.id]]);
    });

    it('presidente não lê o histórico em partes', async () => {
      const { dados } = await comResumos();
      await expect(dados.legado({ sub: 'p', perfil: 'presidente', grupos: [], escopo: 'c' } as any, 'x')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(dados.leve({ sub: 'p', perfil: 'presidente', grupos: [], escopo: 'c' } as any)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('a base completa é igual à base leve mais todas as partes, sem duplicar', async () => {
      const { dados } = await comResumos();
      const completa = await dados.base(adm);
      const l = await dados.leve(adm);
      const partes = await Promise.all(l.partes.map((p: string) => dados.legado(adm, p)));
      const juntas = [...l.entregas, ...partes.flatMap((p: any) => p.entregas)];
      const chave = (e: any) => e.centroId + ':' + e.ano;
      expect(completa.entregas.map(chave).sort()).toEqual(juntas.map(chave).sort());
      expect(new Set(completa.entregas.map(chave)).size).toBe(completa.entregas.length);
    });
  });
});
