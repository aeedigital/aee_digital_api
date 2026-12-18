import { Perfil } from './roles';

export interface Usuario {
  sub: string;
  perfil: Perfil;
  grupos: string[];
  escopo?: string; // presidente: id do centro; coord_regional: id da regional
}

export interface Requisicao {
  metodo: string;
  caminho: string; // sem query string
  query: Record<string, unknown>;
  corpo: Record<string, any>;
}

export interface Resolvedores {
  regionalDoCentro(centroId: string): Promise<string | undefined>;
  centroDaResposta(answerId: string): Promise<string | undefined>;
  centroDoSummary(summaryId: string): Promise<string | undefined>;
  centroDoPass(passId: string): Promise<string | undefined>;
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const LEITURA = ['GET', 'HEAD'];
const CATALOGOS = ['forms', 'questions', 'cadastro-info'];

// Política das rotas antigas (as de /v2 conferem o escopo dentro do próprio serviço).
export async function autorizarLegado(u: Usuario, r: Requisicao, res: Resolvedores): Promise<boolean> {
  const segs = r.caminho.split('/').filter(Boolean);
  const raiz = segs[0];
  const id = segs[1];
  const leitura = LEITURA.includes(r.metodo);
  const esc = u.escopo;

  if (u.perfil === 'rootmaster' || u.perfil === 'admin') return true;

  if (u.perfil === 'coord_geral') {
    if (raiz === 'clearcache') return false;
    if (raiz === 'passes' && !leitura && r.corpo?.groups !== undefined) return false;
    return true;
  }

  if (!esc) return false; // coord_regional e presidente sempre têm escopo
  if (raiz === 'clearcache') return false;
  if (leitura && CATALOGOS.includes(raiz)) return true;
  if (leitura && raiz === 'pessoas') return true;

  const centroDaRegional = async (centroId?: string) =>
    !!centroId && (await res.regionalDoCentro(centroId)) === esc;

  if (u.perfil === 'coord_regional') {
    switch (raiz) {
      case 'regionais':
        if (!id) return leitura;
        return id === esc && (leitura || false);
      case 'centros':
        if (!id) return leitura ? str(r.query.REGIONAL) === esc : str(r.corpo.REGIONAL) === esc;
        if (!leitura && r.metodo === 'DELETE') return false;
        return centroDaRegional(id);
      case 'answers':
        if (!id) return centroDaRegional(str(leitura ? r.query.CENTRO_ID : r.corpo.CENTRO_ID));
        return centroDaRegional(await res.centroDaResposta(id));
      case 'summaries':
        if (id === 'stats') return false;
        if (!id) return centroDaRegional(str(leitura ? r.query.CENTRO_ID : r.corpo.CENTRO_ID));
        return centroDaRegional(await res.centroDoSummary(id));
      case 'passes': {
        if (r.corpo?.groups !== undefined && JSON.stringify(r.corpo.groups) !== '["presidente"]') return false;
        if (!id) return centroDaRegional(str(leitura ? r.query.scope_id : r.corpo.scope_id));
        return centroDaRegional(await res.centroDoPass(id));
      }
      default:
        return false;
    }
  }

  // presidente
  switch (raiz) {
    case 'regionais':
      return leitura && segs.length <= 2;
    case 'centros':
      return !!id && id === esc && r.metodo !== 'DELETE' && r.metodo !== 'POST';
    case 'answers':
      if (!id) return str(leitura ? r.query.CENTRO_ID : r.corpo.CENTRO_ID) === esc;
      return (await res.centroDaResposta(id)) === esc;
    case 'summaries':
      if (id === 'stats' || segs[2] === 'validated-by-coord') return false;
      if (!id) return str(leitura ? r.query.CENTRO_ID : r.corpo.CENTRO_ID) === esc;
      return (await res.centroDoSummary(id)) === esc;
    case 'passes':
      return r.metodo === 'PATCH' && segs[2] === 'last-logged-in' && (await res.centroDoPass(id)) === esc;
    default:
      return false;
  }
}
