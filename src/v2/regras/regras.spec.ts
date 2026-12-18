import { carregarComDados, executar, Entrada } from './regras';

const HOJE = '2026-03-10';
const dados = carregarComDados();
const base = dados.gerarBase(1);
const centro = base.centros[0];
const entrada = (extra: Partial<Entrada> = {}): Entrada => ({
  centro,
  regionais: base.regionais,
  periodos: base.periodos,
  entregas: base.entregas.filter((e: any) => e.centroId === centro.id),
  ...extra,
});
const respostasDo = (AEE: any, r: any, g: string) =>
  Object.fromEntries(AEE.grupo(g).topicos.map((id: string) => [id, AEE.copia(r.respostas[id])]));

// roda o fluxo completo carregando o rascunho de uma chamada para a outra, como o serviço fará
function fluxoAteEtapas(n: number) {
  let atual = executar(entrada(), (AEE, e) => AEE.revisao.abrir(e, centro.id, HOJE));
  let rascunho = atual.resultado.rascunho;
  let entregas = atual.entregas;
  const AEE = require('./regras').regras();
  for (const g of AEE.GRUPOS.slice(0, n)) {
    const s = executar(entrada({ entregas, rascunho }), (A, e) => {
      e.rascunhos[centro.id] = rascunho;
      return A.revisao.confirmar(e, centro.id, g.id, respostasDo(A, rascunho, g.id), HOJE);
    });
    expect(s.resultado.ok).toBe(true);
    rascunho = s.rascunho;
  }
  return { rascunho, entregas };
}

describe('regras da revisão (mesmas do protótipo)', () => {
  it('abre com as respostas do ano anterior e a avaliação em branco', () => {
    const s = executar(entrada(), (AEE, e) => AEE.revisao.abrir(e, centro.id, HOJE));
    expect(s.resultado.situacao).toBe('aberta');
    expect(s.resultado.rascunho.respostas.avaliacao).toEqual({ valores: {} });
  });

  it('etapa bloqueada volta à primeira não confirmada', () => {
    const { rascunho, entregas } = fluxoAteEtapas(1);
    const s = executar(entrada({ entregas, rascunho }), (AEE, e) => AEE.revisao.passoPermitido(rascunho, 3));
    expect(s.resultado).toBe(2);
  });

  it('finalizar sem todas as etapas lista o que falta; com todas cria uma entrega só', () => {
    let { rascunho, entregas } = fluxoAteEtapas(4);
    let s = executar(entrada({ entregas, rascunho }), (A, e) => A.revisao.finalizar(e, centro.id, HOJE));
    expect(s.resultado).toEqual({ ok: false, faltando: ['avaliacao'] });
    ({ rascunho, entregas } = fluxoAteEtapas(5));
    s = executar(entrada({ entregas, rascunho }), (A, e) => A.revisao.finalizar(e, centro.id, HOJE));
    expect(s.resultado.ok).toBe(true);
    expect(s.entregas.filter((x: any) => x.ano === 2026)).toHaveLength(1);
    expect(s.rascunho).toBeUndefined();
  });

  it('atualização depois da entrega grava histórico com origem centro e mantém a 1ª data', () => {
    const { rascunho, entregas } = fluxoAteEtapas(5);
    const fim = executar(entrada({ entregas, rascunho }), (A, e) => A.revisao.finalizar(e, centro.id, HOJE));
    const upd = executar(entrada({ entregas: fim.entregas }), (A, e) => A.revisao.atualizar(e, centro.id, HOJE));
    expect(upd.resultado.ok).toBe(true);
    const novo = JSON.parse(JSON.stringify(upd.rascunho));
    novo.respostas.centro.valores.apelido = 'Apelido novo';
    const fechado = executar(entrada({ entregas: upd.entregas, rascunho: novo }), (A, e) => A.revisao.finalizar(e, centro.id, '2026-03-20'));
    expect(fechado.resultado.ok).toBe(true);
    const e26 = fechado.entregas.find((x: any) => x.ano === 2026);
    expect(e26.entregueEm).toBe(HOJE);
    expect(e26.atualizadaEm).toBe('2026-03-20');
    expect(fechado.alteracoes.map((a: any) => [a.topicoId, a.origem])).toEqual([['centro', 'centro']]);
  });

  it('edição direta da administração grava alteração com origem admin', () => {
    const e0 = entrada();
    const r = executar(e0, (AEE, e) => {
      const ultima = AEE.entregasDoCentro(e.base, centro.id)[0];
      const resp = AEE.copia(ultima.respostas.responsavel);
      resp.valores.nome = 'Nome corrigido';
      return AEE.editarComoAdmin(e, centro.id, 'responsavel', resp, HOJE);
    });
    expect(r.resultado.ok).toBe(true);
    expect(r.alteracoes[0].origem).toBe('admin');
  });
});
