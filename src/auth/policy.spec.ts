import { autorizarLegado, Resolvedores, Usuario } from './policy';

const res: Resolvedores = {
  regionalDoCentro: async (c) => ({ c1: 'r1', c2: 'r1', c9: 'r2' } as any)[c],
  centroDaResposta: async (a) => ({ a1: 'c1', a9: 'c9' } as any)[a],
  centroDoSummary: async (s) => ({ s1: 'c1', s9: 'c9' } as any)[s],
  centroDoPass: async (p) => ({ p1: 'c1', p9: 'c9' } as any)[p],
};
const req = (metodo: string, caminho: string, query: any = {}, corpo: any = {}) => ({ metodo, caminho, query, corpo });
const pres: Usuario = { sub: 'p', perfil: 'presidente', grupos: ['presidente'], escopo: 'c1' };
const coord: Usuario = { sub: 'k', perfil: 'coord_regional', grupos: ['coord_regional'], escopo: 'r1' };
const geral: Usuario = { sub: 'g', perfil: 'coord_geral', grupos: ['coord_geral'] };
const adm: Usuario = { sub: 'a', perfil: 'admin', grupos: ['admin'] };

describe('autorizarLegado', () => {
  it('presidente só mexe no próprio centro', async () => {
    expect(await autorizarLegado(pres, req('GET', '/centros/c1'), res)).toBe(true);
    expect(await autorizarLegado(pres, req('GET', '/centros/c2'), res)).toBe(false);
    expect(await autorizarLegado(pres, req('GET', '/centros/c1/summaries'), res)).toBe(true);
    expect(await autorizarLegado(pres, req('GET', '/answers', { CENTRO_ID: 'c2' }), res)).toBe(false);
    expect(await autorizarLegado(pres, req('PATCH', '/answers/a9', {}, {}), res)).toBe(false);
    expect(await autorizarLegado(pres, req('PATCH', '/answers/a1', {}, {}), res)).toBe(true);
    expect(await autorizarLegado(pres, req('GET', '/passes'), res)).toBe(false);
    expect(await autorizarLegado(pres, req('DELETE', '/centros/c1'), res)).toBe(false);
    expect(await autorizarLegado(pres, req('GET', '/clearcache'), res)).toBe(false);
  });
  it('coord_regional só vê centros da regional', async () => {
    expect(await autorizarLegado(coord, req('GET', '/centros/c2'), res)).toBe(true);
    expect(await autorizarLegado(coord, req('GET', '/centros/c9'), res)).toBe(false);
    expect(await autorizarLegado(coord, req('GET', '/centros', { REGIONAL: 'r2' }), res)).toBe(false);
    expect(await autorizarLegado(coord, req('GET', '/regionais/r2/summaries'), res)).toBe(false);
    expect(await autorizarLegado(coord, req('GET', '/regionais/r1/summaries'), res)).toBe(true);
    expect(await autorizarLegado(coord, req('GET', '/summaries/stats'), res)).toBe(false);
  });
  it('mass assignment: só admin/rootmaster mexem em groups', async () => {
    expect(await autorizarLegado(coord, req('PATCH', '/passes/p1', {}, { groups: ['admin'] }), res)).toBe(false);
    expect(await autorizarLegado(coord, req('PATCH', '/passes/p1', {}, { groups: ['presidente'] }), res)).toBe(true);
    expect(await autorizarLegado(geral, req('PATCH', '/passes/p1', {}, { groups: ['admin'] }), res)).toBe(false);
    expect(await autorizarLegado(adm, req('PATCH', '/passes/p1', {}, { groups: ['admin'] }), res)).toBe(true);
  });
  it('coord_geral não limpa cache; admin sim', async () => {
    expect(await autorizarLegado(geral, req('GET', '/clearcache'), res)).toBe(false);
    expect(await autorizarLegado(adm, req('GET', '/clearcache'), res)).toBe(true);
  });
  it('escopo ausente em perfil com escopo nega tudo', async () => {
    expect(await autorizarLegado({ ...pres, escopo: undefined }, req('GET', '/centros/c1'), res)).toBe(false);
  });
});
