import { converterResumo, converterTodos, dia, dataIso, endereco } from './converter';

// monta um instantâneo no formato do sistema antigo (FORM_SNAPSHOT)
type Q = [string, string, string?]; // [rótulo, resposta, instância]
function resumo(id: string, centroId: string, criado: string, quizzes: Record<string, Q[]>, extra: any = {}) {
  let n = 0;
  return {
    id, centroId, formId: 'f', questions: [], createdAt: new Date(criado),
    formSnapshot: {
      id: 'f', name: 'x', version: 5,
      pages: [{
        pageKey: 'p', pageName: 'p', order: 0,
        quizzes: Object.entries(quizzes).map(([category, qs], i) => ({
          quizKey: 'q' + i, category, order: i,
          groups: [{
            groupKey: 'g' + i, isMultiple: true, order: 0,
            questions: qs.map(([label], j) => ({ questionId: 'q' + i + '_' + j, label, answerType: 'String', isRequired: false, presetValues: [], order: j })),
            occurrences: [...new Set(qs.map((q) => q[2] || 'o0'))].map((oc, k) => ({
              occurrenceId: oc, order: k,
              answers: qs.map((q, j) => [q, j] as const).filter(([q]) => (q[2] || 'o0') === oc)
                .map(([q, j]) => ({ questionId: 'q' + i + '_' + j, rawValue: q[1], displayValue: q[1] })),
            })),
          }],
        })),
      }],
    },
    ...extra,
  } as any;
}

const ctx = {
  regionalPorNome: new Map([['abc', 'r1']]),
  periodos: [{ ano: 2026, de: '2026-01-19', ate: '2026-04-13' }],
};
const base = {
  'CENTRO ESPÍRITA': [['Nome do centro (Ex: AME)', 'Casa Luz'], ['Apelido do centro (Ex: AME)', 'Luz'], ['Regional', 'ABC'], ['Data de Fundação', '1990-05-04T00:00:00.000Z'], ['Telefone (se houver)', '1199']] as Q[],
  'LOCALIZAÇÃO': [['Cidade', 'Santo André'], ['UF', 'SP']] as Q[],
  'Assistência Espiritual': [['Dia da semana', 'TERÇA-FEIRA', 'a'], ['Horário de Início', '20:00', 'a'], ['Dia da semana', 'SÁBADO', 'b'], ['Horário de Início', '15:30', 'b']] as Q[],
  'Evangelização Infantil': [['Dia da semana', 'DOMINGO'], ['Horário de Início', '09:00'], ['Total de Crianças', '12']] as Q[],
  'Mocidade': [['Dia da semana', 'Não se Aplica'], ['Total de Alunos', '']] as Q[],
  'Outros Trabalhos': [['Entrega cestas básicas?', 'true'], ['Possui apoio à Gestante', 'false']] as Q[],
  'Avaliação do Cadastro': [['Como você avalia o cadastro deste ano?', 'Péssimo']] as Q[],
  'Auto Avaliação': [['O Estatuto da AEE define que o Grupo Integrado ("GI") é aquele', 'Integrado']] as Q[],
};

describe('conversor do formulário antigo', () => {
  it('converte dados da casa, trabalhos e avaliação', () => {
    const e = converterResumo(resumo('s1', 'c1', '2026-02-10T12:00:00Z', base), ctx)!;
    expect(e).toMatchObject({ centroId: 'c1', ano: 2026, entregueEm: '2026-02-10', origem: 'revisao', legado: true, analise: null });
    expect(e.respostas.centro.valores).toMatchObject({ regional: 'r1', nome: 'Casa Luz', apelido: 'Luz', fundacao: '1990-05-04', telefone: '1199' });
    expect(e.respostas.localizacao.valores).toMatchObject({ cidade: 'Santo André', uf: 'SP' });
    expect(e.respostas.assistencia).toEqual({ oferece: true, valores: { agendas: [{ dia: 'Terça-feira', hora: '20:00' }, { dia: 'Sábado', hora: '15:30' }] } });
    expect(e.respostas.evangelizacao).toEqual({ oferece: true, valores: { agenda: { dia: 'Domingo', hora: '09:00' } } });
    expect(e.respostas.mocidade.oferece).toBe(false);
    expect(e.respostas.outros.valores).toEqual({ cestas: true, gestante: false });
    expect(e.respostas.avaliacao.valores.nota).toBe('Ruim');
    expect(e.respostas.autoavaliacao.valores.situacao).toBe('Integrado');
  });

  it('traz a análise do coordenador quando validada', () => {
    const r = resumo('s1', 'c1', '2026-02-10T12:00:00Z', { ...base, Coordenador: [['Situação', 'Integrada'], ['Foi frequente nas reuniões', 'Sim']] },
      { validatedByCoordAt: new Date('2026-03-01T10:00:00Z') });
    expect(converterResumo(r, ctx)!.analise).toEqual({ situacao: 'Integrada', frequente: 'Sim', finalizadaEm: '2026-03-01' });
  });

  it('sem validação da coordenação não há análise', () => {
    const r = resumo('s1', 'c1', '2026-02-10T12:00:00Z', { ...base, Coordenador: [['Situação', 'Integrada']] });
    expect(converterResumo(r, ctx)!.analise).toBeNull();
  });

  it('resumo sem instantâneo é ignorado, não inventado', () => {
    const r = { id: 'x', centroId: 'c', formId: 'f', questions: [], createdAt: new Date() } as any;
    expect(converterResumo(r, ctx)).toBeNull();
    expect(converterTodos([r], ctx).ignorados).toEqual(['x']);
  });

  it('ano fora dos períodos conhecidos usa o ano da data; mesmo centro e ano fica com o mais recente', () => {
    const velho = resumo('a', 'c1', '2023-03-01T00:00:00Z', base);
    const a = resumo('b', 'c1', '2026-02-01T00:00:00Z', base);
    const b = resumo('c', 'c1', '2026-03-01T00:00:00Z', base);
    const { entregas } = converterTodos([velho, a, b], ctx);
    expect(entregas.map((e) => [e.ano, e.resumoId]).sort()).toEqual([[2023, 'a'], [2026, 'c']]);
  });

  it('resumo criado depois do fim do período, em ano com período conhecido, não é entrega', () => {
    const noPeriodo = resumo('a', 'c1', '2026-02-01T00:00:00Z', base);
    const depois = resumo('b', 'c1', '2026-12-10T00:00:00Z', base);
    const soDepois = resumo('c', 'c2', '2026-12-10T00:00:00Z', base);
    const { entregas } = converterTodos([noPeriodo, depois, soDepois], ctx);
    expect(entregas.map((e) => [e.centroId, e.resumoId])).toEqual([['c1', 'a']]);
  });

  it('descarta site e redes que não são endereço nem @usuário', () => {
    expect([endereco('-'), endereco(' '), endereco('Fraternidade Espírita'), endereco('www.exemplo.org.br'), endereco('https://x.org/p')]).toEqual(['', '', '', 'www.exemplo.org.br', 'https://x.org/p']);
    expect([endereco('@casa.espirita', true), endereco('@casa.espirita')]).toEqual(['@casa.espirita', '']);
  });

  it('análise do coordenador vem da lista plana quando o instantâneo não a traz; frequência só Sim/Não', () => {
    const r = resumo('a', 'c1', '2026-02-01T00:00:00Z', base, { validatedByCoordAt: new Date('2026-03-02T00:00:00Z') });
    (r as any).questions = [
      { questionId: 'x', answer: ' ', questionLabel: 'Situação' },
      { questionId: 'y', answer: 'Inscrita', questionLabel: 'Situação' },
      { questionId: 'z', answer: '100%', questionLabel: 'Foi frequente nas reuniões' },
      { questionId: 'w', answer: 'Sim', questionLabel: 'Foi frequente nas reuniões' },
    ];
    expect(converterResumo(r as any, ctx)!.analise).toEqual({ situacao: 'Inscrita', frequente: 'Sim', finalizadaEm: '2026-03-02' });
    const sem = resumo('b', 'c1', '2026-02-01T00:00:00Z', base);
    (sem as any).questions = (r as any).questions;
    expect(converterResumo(sem as any, ctx)!.analise).toBeNull(); // sem validação da coordenação não há análise
  });

  it('utilitários de dia e data', () => {
    expect(dia('SEGUNDA-FEIRA')).toBe('Segunda-feira');
    expect(dia('Não se Aplica')).toBe('');
    expect(dataIso('04/05/1990')).toBe('1990-05-04');
  });
});
