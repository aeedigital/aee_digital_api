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
  return { dados: new DadosService(store, centros, regionais, info), store, r1, r2, c1, c2 };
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
    expect((await dados.base(adm)).periodos).toEqual([{ ano: 2026, de: '2026-01-19', ate: '2026-04-13' }]);
  });
});
