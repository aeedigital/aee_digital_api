import { Summary, SummaryFormSnapshot } from '../../domain/entities/summary';

// Converte um resumo do sistema antigo (FORM_SNAPSHOT) para o formato de entrega do novo cadastro.
// Função pura: não lê nem grava nada. Quem chama decide o que fazer com o resultado.

export interface ContextoLegado {
  /** nome da regional (sem acento, minúsculo) -> id */
  regionalPorNome: Map<string, string>;
  /** períodos do cadastro, em ISO, para descobrir o ano de uma data */
  periodos: { ano: number; de: string; ate: string }[];
}

export interface EntregaConvertida {
  centroId: string;
  ano: number;
  entregueEm: string;
  respostas: Record<string, any>;
  analise: { situacao: string; frequente: string; finalizadaEm: string } | null;
  origem: 'revisao';
  legado: true;
  resumoId: string;
}

const norm = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

// categoria do formulário antigo -> tópico de trabalho do novo
const TRABALHOS: Record<string, string> = {
  'assistencia espiritual': 'assistencia',
  'curso basico do espiritismo': 'cursoBasico',
  'escola de aprendizes do evangelho': 'eae',
  'curso de mediuns': 'mediuns',
  'evangelizacao infantil': 'evangelizacao',
  'pre-mocidade': 'preMocidade',
  'mocidade': 'mocidade',
  'escola de aprendizes a distancia': 'eaeDistancia',
  'escola de aprendizes a distancia em grupo': 'eaeDistancia',
  'falando ao coracao': 'falandoCoracao',
  'projeto andre luiz': 'andreLuiz',
  'paulo de tarso': 'pauloTarso',
};
const COM_AGENDA = new Set(['evangelizacao', 'preMocidade']);
const DIAS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
const AVALIACAO: Record<string, string> = { 'otimo': 'Ótimo', 'bom': 'Bom', 'regular': 'Regular', 'ruim': 'Ruim', 'pessimo': 'Ruim' };

const sim = (v: string) => ['true', 'sim', 's', '1'].includes(norm(v));
const vazio = (v: unknown) => v === undefined || v === null || String(v).trim() === '';

export function dia(valor: string): string {
  const k = norm(valor);
  return DIAS.find((d) => norm(d) === k) || '';
}

export function dataIso(valor: string): string {
  const v = String(valor || '').trim();
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = v.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso ? iso[1] : '';
}

interface Linha { categoria: string; rotulo: string; valor: string; grupo: string; instancia: string; ordem: number }

function linhas(snap?: SummaryFormSnapshot): Linha[] {
  const saida: Linha[] = [];
  for (const p of snap?.pages || []) for (const q of p.quizzes || []) for (const g of q.groups || []) {
    for (const o of g.occurrences || []) for (const a of o.answers || []) {
      const pergunta = g.questions.find((x) => x.questionId === a.questionId);
      saida.push({
        categoria: q.category, rotulo: pergunta?.label || '', valor: String(a.displayValue ?? a.rawValue ?? ''),
        grupo: g.groupKey, instancia: o.occurrenceId, ordem: o.order,
      });
    }
  }
  return saida;
}

const acha = (ls: Linha[], categoria: string, rotulo: string | RegExp) =>
  ls.filter((l) => norm(l.categoria) === norm(categoria) && (typeof rotulo === 'string' ? norm(l.rotulo) === norm(rotulo) : rotulo.test(norm(l.rotulo))));
const primeiro = (ls: Linha[], categoria: string, rotulo: string | RegExp) => acha(ls, categoria, rotulo)[0]?.valor ?? '';
const em = (ls: Linha[], rotulo: string | RegExp) =>
  ls.find((l) => (typeof rotulo === 'string' ? norm(l.rotulo) === norm(rotulo) : rotulo.test(norm(l.rotulo))))?.valor ?? '';

// mesmas regras de validação do protótipo (frontend/js/core/validacao.js)
const ENDERECO = /^(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#]\S*)?$/i;
const USUARIO = /^@[a-z0-9._]{3,30}$/i;
export function endereco(v: any, aceitaUsuario = false): string {
  const t = String(v ?? '').trim();
  return ENDERECO.test(t) || (aceitaUsuario && USUARIO.test(t)) ? t : '';
}

export function anoDoPeriodo(data: string, periodos: ContextoLegado['periodos']): number {
  const p = periodos.find((x) => data >= x.de && data <= x.ate);
  return p ? p.ano : Number(data.slice(0, 4));
}

export function converterResumo(resumo: Summary, ctx: ContextoLegado): EntregaConvertida | null {
  const todas = linhas(resumo.formSnapshot);
  if (!todas.length || !resumo.createdAt) return null; // sem o instantâneo não dá para saber a categoria de cada resposta
  const coord = [...linhas(resumo.coordinationSnapshot), ...todas.filter((l) => norm(l.categoria) === 'coordenador')];
  const ls = todas;
  const entregueEm = dataIso(new Date(resumo.createdAt).toISOString());
  // resumos criados fora do período do cadastro, em ano que tem período conhecido, não são entregas desse ano
  // (dados reais: resumos gerados depois do fim do cadastro não foram entregues pelo centro)
  const noPeriodo = ctx.periodos.some((x) => entregueEm >= x.de && entregueEm <= x.ate);
  const anoTemPeriodo = ctx.periodos.some((x) => x.ano === Number(entregueEm.slice(0, 4)));
  if (!noPeriodo && anoTemPeriodo) return null;
  const ano = anoDoPeriodo(entregueEm, ctx.periodos);

  const contato = (categoria: string, prefixo: RegExp) => ({
    nome: primeiro(ls, categoria, new RegExp('nome' + prefixo.source)),
    telefone: primeiro(ls, categoria, new RegExp('telefone' + prefixo.source)),
    email: primeiro(ls, categoria, new RegExp('e-?mail' + prefixo.source)),
  });
  const regionalNome = primeiro(ls, 'CENTRO ESPÍRITA', 'Regional');

  const respostas: Record<string, any> = {
    centro: {
      regional: ctx.regionalPorNome.get(norm(regionalNome)) || '',
      nome: primeiro(ls, 'CENTRO ESPÍRITA', /^nome do centro/),
      apelido: primeiro(ls, 'CENTRO ESPÍRITA', /^apelido do centro/),
      cnpj: primeiro(ls, 'CENTRO ESPÍRITA', /^cnpj/),
      telefone: primeiro(ls, 'CENTRO ESPÍRITA', /^telefone/),
      whatsapp: '',
      fundacao: dataIso(primeiro(ls, 'CENTRO ESPÍRITA', /^data de fundacao/)),
      // o formulário antigo aceitava qualquer texto ("-", o nome da casa); o novo só aceita endereço ou @usuário
      site: endereco(primeiro(ls, 'CENTRO ESPÍRITA', /^site/)),
      facebook: endereco(primeiro(ls, 'CENTRO ESPÍRITA', /^facebook/), true),
      instagram: endereco(primeiro(ls, 'CENTRO ESPÍRITA', /^instagram/), true),
      acessibilidade: '', // o formulário antigo não perguntava
      autorizaSite: resumo.publicationAuthorized ?? sim(em(ls, /^voce autoriza a divulgacao/)),
    },
    localizacao: {
      endereco: primeiro(ls, 'LOCALIZAÇÃO', /^endereco/),
      bairro: primeiro(ls, 'LOCALIZAÇÃO', /^bairro/),
      cidade: primeiro(ls, 'LOCALIZAÇÃO', /^cidade/),
      uf: primeiro(ls, 'LOCALIZAÇÃO', /^uf/),
      cep: primeiro(ls, 'LOCALIZAÇÃO', /^cep/),
      pais: primeiro(ls, 'LOCALIZAÇÃO', /^pais/),
      sedePropria: vazio(em(ls, /^possui sede propria/)) ? '' : sim(em(ls, /^possui sede propria/)),
    },
    responsavel: {
      nome: primeiro(ls, 'RESPONSÁVEL PELO CADASTRO', /^seu nome/),
      telefone: primeiro(ls, 'RESPONSÁVEL PELO CADASTRO', /^seu telefone/),
      email: primeiro(ls, 'RESPONSÁVEL PELO CADASTRO', /^seu e-?mail/),
    },
    diretoria: contato('DIRETORIA/PRESIDÊNCIA', /.*presidente/),
  };

  // trabalhos: oferece quando alguma resposta útil existe (dia diferente de "Não se Aplica", ou qualquer número/nome)
  for (const [cat, topico] of Object.entries(TRABALHOS)) {
    const respondidas = ls.filter((l) => norm(l.categoria) === cat && !vazio(l.valor));
    const agendas = ls.filter((l) => norm(l.categoria) === cat && /^dia da semana/.test(norm(l.rotulo)))
      .map((d) => {
        const hora = ls.find((h) => h.instancia === d.instancia && /^horario de inicio/.test(norm(h.rotulo)))?.valor || '';
        return { dia: dia(d.valor), hora: hora.slice(0, 5) };
      }).filter((a) => a.dia);
    const oferece = respondidas.some((l) => !/^dia da semana/.test(norm(l.rotulo)) || dia(l.valor));
    if (topico === 'eaeDistancia' && respostas.eaeDistancia?.oferece) continue; // 2 categorias antigas viram 1 tópico
    const valores: Record<string, any> = {};
    if (topico === 'assistencia') valores.agendas = agendas;
    else if (COM_AGENDA.has(topico)) valores.agenda = agendas[0] || { dia: '', hora: '' };
    respostas[topico] = { oferece, valores };
  }
  respostas.grupoPais = { oferece: false, valores: {} }; // não existia no formulário antigo

  respostas.outros = {
    cestas: sim(em(ls, /^entrega cestas/)),
    gestante: sim(em(ls, /^possui apoio a gestante/)),
  };
  respostas.autoavaliacao = { situacao: em(ls, /^o estatuto da aee/) ? (norm(em(ls, /^o estatuto da aee/)) === 'integrado' ? 'Integrado' : 'Inscrito') : '' };
  respostas.avaliacao = { nota: AVALIACAO[norm(em(ls, /^como voce avalia o cadastro/))] || '' };

  // cada tópico fica no formato { valores } (dados) ou { oferece, valores } (trabalho)
  for (const t of ['centro', 'localizacao', 'responsavel', 'diretoria', 'outros', 'autoavaliacao', 'avaliacao']) {
    respostas[t] = { valores: respostas[t] };
  }

  // a resposta do coordenador está no instantâneo só em parte dos resumos; nos demais (dados reais: a maioria)
  // ela vem na lista plana de respostas do resumo. "Foi frequente" aparece repetida, com porcentagens: só vale Sim/Não.
  const plana = (rotulo: RegExp, aceita?: string[]) => (resumo.questions || [])
    .map((q: any) => ({ r: norm(q.questionLabel || ''), v: String(q.answer ?? '').trim() }))
    .find((x) => rotulo.test(x.r) && x.v && (!aceita || aceita.includes(x.v)))?.v ?? '';
  const situacao = em(coord, /^situacao/).trim() || plana(/^situacao/);
  const frequenteSnap = em(coord, /^foi frequente/).trim();
  const frequente = ['Sim', 'Não'].includes(frequenteSnap) ? frequenteSnap : plana(/^foi frequente/, ['Sim', 'Não']);
  const analise = resumo.validatedByCoordAt && situacao
    ? { situacao, frequente, finalizadaEm: dataIso(new Date(resumo.validatedByCoordAt).toISOString()) }
    : null;

  return { centroId: resumo.centroId, ano, entregueEm, respostas, analise, origem: 'revisao', legado: true, resumoId: resumo.id };
}

/** Uma entrega por centro e ano: vence o resumo mais recente. */
export function converterTodos(resumos: Summary[], ctx: ContextoLegado): { entregas: EntregaConvertida[]; ignorados: string[] } {
  const porChave = new Map<string, EntregaConvertida & { _criado: string }>();
  const ignorados: string[] = [];
  for (const r of resumos) {
    const e = converterResumo(r, ctx);
    if (!e) { ignorados.push(r.id); continue; }
    const chave = e.centroId + ':' + e.ano;
    const criado = new Date(r.createdAt as Date).toISOString();
    const atual = porChave.get(chave);
    if (!atual || criado > atual._criado) porChave.set(chave, { ...e, _criado: criado });
  }
  return { entregas: [...porChave.values()].map(({ _criado, ...e }) => e), ignorados };
}
