import { Injectable } from '@nestjs/common';

const MAX_FALHAS = 5;
const JANELA_MS = 15 * 60 * 1000;

// Contagem em memória por instância da Lambda: reduz tentativas em série;
// o limite global fica no throttling do API Gateway/WAF (ver entrega/backend).
@Injectable()
export class LoginThrottle {
  private falhas = new Map<string, number[]>();

  private recentes(chave: string, agora: number): number[] {
    const l = (this.falhas.get(chave) || []).filter((t) => agora - t < JANELA_MS);
    this.falhas.set(chave, l);
    return l;
  }

  bloqueado(usuario: string, ip: string, agora = Date.now()): boolean {
    return (
      this.recentes('u:' + usuario.toLowerCase(), agora).length >= MAX_FALHAS ||
      this.recentes('i:' + ip, agora).length >= MAX_FALHAS * 4
    );
  }

  falhou(usuario: string, ip: string, agora = Date.now()): void {
    this.recentes('u:' + usuario.toLowerCase(), agora).push(agora);
    this.recentes('i:' + ip, agora).push(agora);
  }

  ok(usuario: string): void {
    this.falhas.delete('u:' + usuario.toLowerCase());
  }
}
