export type Perfil = 'admin' | 'coord_geral' | 'coord_regional' | 'presidente' | 'rootmaster';

// mesma ordem de prioridade do front atual (lib/access-control.ts)
export const PRIORIDADE: Perfil[] = ['rootmaster', 'admin', 'coord_geral', 'coord_regional', 'presidente'];

export const ehPerfil = (v: string): v is Perfil => (PRIORIDADE as string[]).includes(v);

export function perfilPrincipal(grupos: string[] = []): Perfil | undefined {
  return PRIORIDADE.find((p) => grupos.includes(p));
}
