export const V2_STORE = Symbol('V2_STORE');

export interface V2Store {
  entregasDoCentro(centroId: string): Promise<any[]>;
  salvarEntrega(entrega: any): Promise<void>; // upsert por (centroId, ano)
  rascunhoDoCentro(centroId: string): Promise<any | null>;
  salvarRascunho(centroId: string, rascunho: any): Promise<void>;
  apagarRascunho(centroId: string): Promise<void>;
  adicionarAlteracoes(lista: any[]): Promise<void>;
  alteracoesDoCentro(centroId: string): Promise<any[]>;
  todasEntregas(filtro?: { ano?: number }): Promise<any[]>;
  todasAlteracoes(): Promise<any[]>;
}

export class MemoryV2Store implements V2Store {
  private entregas = new Map<string, any>();
  private rascunhos = new Map<string, any>();
  private alteracoes: any[] = [];
  private copia = <T>(x: T): T => JSON.parse(JSON.stringify(x));

  async entregasDoCentro(c: string) { return this.copia([...this.entregas.values()].filter((e) => e.centroId === c)); }
  async salvarEntrega(e: any) { this.entregas.set(e.centroId + ':' + e.ano, this.copia(e)); }
  async rascunhoDoCentro(c: string) { return this.rascunhos.has(c) ? this.copia(this.rascunhos.get(c)) : null; }
  async salvarRascunho(c: string, r: any) { this.rascunhos.set(c, this.copia(r)); }
  async apagarRascunho(c: string) { this.rascunhos.delete(c); }
  async adicionarAlteracoes(l: any[]) { this.alteracoes.push(...this.copia(l)); }
  async alteracoesDoCentro(c: string) { return this.copia(this.alteracoes.filter((a) => a.centroId === c)); }
  async todasAlteracoes() { return this.copia(this.alteracoes); }
  async todasEntregas(f?: { ano?: number }) {
    return this.copia([...this.entregas.values()].filter((e) => !f?.ano || e.ano === f.ano));
  }
}
