import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';

// As regras da revisão (tópicos, validação, confirmação, entrega, atualização) são as MESMAS do
// protótipo: vendor/*.js é cópia de prototipo-cadastro/js/core (ver entrega/backend/scripts/sincronizar-regras.sh).
// Rodam em um contexto isolado, sem tocar no global do servidor.

const ARQUIVOS = ['schema.js', 'validacao.js', 'formato.js', 'revisao.js'];

export interface CentroBase { id: string; nome: string; apelido: string; regionalId: string | null; status: string }
export interface Periodo { ano: number; de: string; ate: string }
export interface Entrada {
  centro: CentroBase;
  regionais: { id: string; pais: string }[];
  periodos: Periodo[];
  entregas: any[];
  rascunho?: any;
}
export interface Saida<R> {
  resultado: R;
  rascunho?: any;
  entregas: any[];
  alteracoes: any[];
  centro: CentroBase;
}

let contexto: any;
function carregar(arquivos: string[] = ARQUIVOS, pasta = path.join(__dirname, 'vendor')): any {
  const ctx: any = vm.createContext({});
  vm.runInContext('globalThis.AEE = { copia: (x) => JSON.parse(JSON.stringify(x)) };', ctx);
  for (const a of arquivos) vm.runInContext(fs.readFileSync(path.join(pasta, a), 'utf8'), ctx, { filename: a });
  return ctx.AEE;
}

export const regras = (): any => (contexto ??= carregar());
export const carregarComDados = (): any =>
  carregar(['dados.js'], path.join(__dirname, 'test-support')) && (() => {
    const ctx: any = vm.createContext({});
    vm.runInContext('globalThis.AEE = { copia: (x) => JSON.parse(JSON.stringify(x)) };', ctx);
    for (const [pasta, a] of [['vendor', 'schema.js'], ['vendor', 'validacao.js'], ['vendor', 'formato.js'], ['test-support', 'dados.js']]) {
      vm.runInContext(fs.readFileSync(path.join(__dirname, pasta, a), 'utf8'), ctx, { filename: a });
    }
    return ctx.AEE;
  })();

const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function executar<R>(entrada: Entrada, fn: (AEE: any, estado: any) => R): Saida<R> {
  const AEE = regras();
  const centro = copia(entrada.centro);
  const estado: any = {
    base: {
      centros: [centro],
      regionais: copia(entrada.regionais),
      periodos: copia(entrada.periodos),
      entregas: copia(entrada.entregas),
      alteracoes: [],
    },
    rascunhos: entrada.rascunho ? { [centro.id]: copia(entrada.rascunho) } : {},
    salvar: () => undefined,
  };
  const resultado = fn(AEE, estado);
  return {
    resultado: copia(resultado),
    rascunho: estado.rascunhos[centro.id] ? copia(estado.rascunhos[centro.id]) : undefined,
    entregas: copia(estado.base.entregas),
    alteracoes: copia(estado.base.alteracoes),
    centro: copia(estado.base.centros[0]),
  };
}
