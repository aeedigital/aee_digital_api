import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';

export interface TokenPayload {
  sub: string; // id em passes
  perfil: string;
  grupos: string[];
  escopo?: string;
}

export const VALIDADE_PADRAO_S = 8 * 60 * 60;

@Injectable()
export class TokenService {
  private segredo(): string {
    const s = process.env.JWT_SECRET?.trim();
    if (!s || s.length < 32) {
      throw new Error('JWT_SECRET ausente ou com menos de 32 caracteres');
    }
    return s;
  }

  sign(payload: TokenPayload, validadeSegundos = VALIDADE_PADRAO_S): string {
    return jwt.sign(payload, this.segredo(), { algorithm: 'HS256', expiresIn: validadeSegundos });
  }

  verify(token: string): TokenPayload {
    try {
      return jwt.verify(token, this.segredo(), { algorithms: ['HS256'] }) as unknown as TokenPayload;
    } catch (e: any) {
      if (e?.message?.includes('JWT_SECRET')) throw e;
      throw new UnauthorizedException('Sessão inválida ou expirada');
    }
  }
}
