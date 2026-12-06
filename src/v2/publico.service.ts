import { Inject, Injectable } from '@nestjs/common';
import { CentrosAppService } from '../application/centros/centros.service';
import { toCentroResponse } from '../centros/centro.presenter';
import { V2_STORE, V2Store } from './v2.store';

const sem = (s: string) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
const codigo = (s: string) => sem(s).replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const DIA: Record<string, string> = {
  'Segunda-feira': 'SEGUNDA-FEIRA', 'Terça-feira': 'TERCA-FEIRA', 'Quarta-feira': 'QUARTA-FEIRA',
  'Quinta-feira': 'QUINTA-FEIRA', 'Sexta-feira': 'SEXTA-FEIRA', 'Sábado': 'SABADO', 'Domingo': 'DOMINGO',
};
// tópico novo -> [código, nome] iguais aos que o site "encontrar centro" já conhece
const TRABALHOS: Record<string, [string, string]> = {
  assistencia: ['ASSISTENCIA_ESPIRITUAL', 'Assistência Espiritual'],
  evangelizacao: ['EVANGELIZACAO_INFANTIL', 'Evangelização Infantil'],
  preMocidade: ['PRE_MOCIDADE', 'Pré-Mocidade'],
  mocidade: ['MOCIDADE', 'Mocidade'],
  cursoBasico: ['CURSO_BASICO_DO_ESPIRITISMO', 'Curso Básico do Espiritismo'],
  eae: ['ESCOLA_DE_APRENDIZES_DO_EVANGELHO', 'Escola de Aprendizes do Evangelho'],
  mediuns: ['CURSO_DE_MEDIUNS', 'Curso de Médiuns'],
  eaeDistancia: ['ESCOLA_DE_APRENDIZES_A_DISTANCIA', 'Escola de Aprendizes à Distância'],
  falandoCoracao: ['FALANDO_AO_CORACAO', 'Falando ao Coração'],
  andreLuiz: ['PROJETO_ANDRE_LUIZ', 'Projeto André Luiz'],
  pauloTarso: ['PAULO_DE_TARSO', 'Paulo de Tarso'],
};

/** Atividades e encontros no formato de ATENDIMENTOS que o site já consome. */
export function atendimentosDe(respostas: Record<string, any>, atualizadoEm: string) {
  const atividades: any[] = [];
  for (const [topico, [cod, nome]] of Object.entries(TRABALHOS)) {
    const r = respostas?.[topico];
    if (!r || r.oferece !== true) continue;
    const agendas = topico === 'assistencia' ? r.valores?.agendas : r.valores?.agenda ? [r.valores.agenda] : [];
    const encontros = (agendas || []).filter((a: any) => a?.dia && a?.hora && DIA[a.dia])
      .map((a: any, i: number) => ({ DIA: DIA[a.dia], HORARIO_INICIO: a.hora, GROUP_INSTANCE_ID: `v2-${topico}-${i}` }));
    atividades.push({ CODIGO: cod, NOME: nome, ENCONTROS: encontros });
  }
  return { ATUALIZADO_EM: atualizadoEm, ATIVIDADES: atividades, PUBLICOS: [] };
}

const preenchido = (v: unknown) => typeof v === 'string' && v.trim() !== '';

// Lista pública de centros para o site "encontrar centro". Sem dados de pessoas (a resposta do centro
// nunca teve). O que a casa entregou no sistema novo vale mais que o resumo antigo; sem autorização de
// divulgação, não sai horário nenhum.
@Injectable()
export class PublicoService {
  constructor(
    private readonly centros: CentrosAppService,
    @Inject(V2_STORE) private readonly store: V2Store,
  ) {}

  async listar() {
    const lista = await this.centros.findAll({}, { includeAttendance: true });
    const ultima = new Map<string, any>();
    for (const e of await this.store.todasEntregas()) {
      if (e.legado) continue;
      const a = ultima.get(e.centroId);
      if (!a || e.ano > a.ano || (e.ano === a.ano && String(e.atualizadaEm || e.entregueEm) > String(a.atualizadaEm || a.entregueEm))) ultima.set(e.centroId, e);
    }
    return lista.map((c) => {
      const saida: any = toCentroResponse(c);
      const e = ultima.get(c.id);
      if (!e) return saida;
      const cadastro = e.respostas?.centro?.valores || {};
      const lugar = e.respostas?.localizacao?.valores || {};
      const troca = (chave: string, v: unknown) => { if (preenchido(v)) saida[chave] = String(v).trim(); };
      troca('NOME_CENTRO', cadastro.nome); troca('NOME_CURTO', cadastro.apelido); troca('CNPJ_CENTRO', cadastro.cnpj);
      troca('SITE', cadastro.site); troca('TELEFONE', cadastro.telefone);
      troca('ENDERECO', lugar.endereco); troca('BAIRRO', lugar.bairro); troca('CIDADE', lugar.cidade);
      troca('ESTADO', lugar.uf); troca('CEP', lugar.cep); troca('PAIS', lugar.pais);
      if (cadastro.autorizaSite === true) saida.ATENDIMENTOS = atendimentosDe(e.respostas, e.atualizadaEm || e.entregueEm);
      else delete saida.ATENDIMENTOS;
      return saida;
    });
  }
}
