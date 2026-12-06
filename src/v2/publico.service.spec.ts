import { PublicoService, atendimentosDe } from './publico.service';
import { MemoryV2Store } from './v2.store';

const centro = (id: string, extra: any = {}) => ({
  id, nomeCentro: 'Casa ' + id, nomeCurto: id, cnpjCentro: '', dataFundacao: '', regional: 'r', endereco: 'Rua Velha 1', cep: '', bairro: '',
  cidade: 'Santo André', estado: 'SP', pais: 'Brasil', funcionamento: { segunda: [], terca: [], quarta: [], quinta: [], sexta: [], sabado: [], domingo: [] },
  ...extra,
});
const entrega = (centroId: string, ano: number, autoriza: boolean, extra: any = {}) => ({
  centroId, ano, entregueEm: ano + '-02-10', origem: 'revisao',
  respostas: {
    centro: { valores: { nome: 'Casa Nova', autorizaSite: autoriza } },
    localizacao: { valores: { endereco: 'Rua Nova 2', cidade: 'Mauá', uf: 'SP' } },
    assistencia: { oferece: true, valores: { agendas: [{ dia: 'Terça-feira', hora: '20:00' }, { dia: 'Sábado', hora: '15:30' }] } },
    evangelizacao: { oferece: true, valores: { agenda: { dia: 'Domingo', hora: '09:00' } } },
    mocidade: { oferece: false, valores: {} },
    eaeDistancia: { oferece: true, valores: {} },
  },
  ...extra,
});
const servico = async (centros: any[], entregas: any[]) => {
  const store = new MemoryV2Store();
  for (const e of entregas) await store.salvarEntrega(e);
  return new PublicoService({ findAll: async () => centros } as any, store);
};

describe('lista pública de centros', () => {
  it('sem entrega nova devolve o centro como está', async () => {
    const [c] = await (await servico([centro('c1')], [])).listar();
    expect(c).toMatchObject({ _id: 'c1', NOME_CENTRO: 'Casa c1', ENDERECO: 'Rua Velha 1' });
    expect(c.ATENDIMENTOS).toBeUndefined();
  });

  it('com entrega nova e divulgação autorizada, usa nome, endereço e horários do sistema novo', async () => {
    const [c] = await (await servico([centro('c1')], [entrega('c1', 2026, true)])).listar();
    expect(c).toMatchObject({ NOME_CENTRO: 'Casa Nova', ENDERECO: 'Rua Nova 2', CIDADE: 'Mauá' });
    expect(c.ATENDIMENTOS.ATIVIDADES.map((a: any) => a.CODIGO)).toEqual(['ASSISTENCIA_ESPIRITUAL', 'EVANGELIZACAO_INFANTIL', 'ESCOLA_DE_APRENDIZES_A_DISTANCIA']);
    expect(c.ATENDIMENTOS.ATIVIDADES[0].ENCONTROS).toEqual([
      { DIA: 'TERCA-FEIRA', HORARIO_INICIO: '20:00', GROUP_INSTANCE_ID: 'v2-assistencia-0' },
      { DIA: 'SABADO', HORARIO_INICIO: '15:30', GROUP_INSTANCE_ID: 'v2-assistencia-1' },
    ]);
  });

  it('sem autorização de divulgação não sai horário, mesmo que o resumo antigo tivesse', async () => {
    const velho = centro('c1', { attendanceSummary: { id: 's', attendance: { activities: [], audiences: [] } } });
    const [c] = await (await servico([velho], [entrega('c1', 2026, false)])).listar();
    expect(c.ATENDIMENTOS).toBeUndefined();
  });

  it('vale a entrega mais recente do centro; entrega vinda do antigo (legado) não sobrescreve', async () => {
    const e25 = entrega('c1', 2025, true); e25.respostas.centro.valores.nome = 'Casa 2025';
    const antigo: any = entrega('c1', 2027, true, { legado: true });
    const [c] = await (await servico([centro('c1')], [e25, entrega('c1', 2026, true), antigo])).listar();
    expect(c.NOME_CENTRO).toBe('Casa Nova');
  });

  it('atendimentosDe ignora horário incompleto', () => {
    const r = atendimentosDe({ assistencia: { oferece: true, valores: { agendas: [{ dia: 'Sábado', hora: '' }] } } }, '2026-01-01');
    expect(r.ATIVIDADES[0].ENCONTROS).toEqual([]);
  });
});
