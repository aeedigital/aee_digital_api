import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

const CUSTO = 12;

@Injectable()
export class PasswordService {
  hash(senha: string): Promise<string> {
    return bcrypt.hash(senha, CUSTO);
  }

  verify(senha: string, hash: string): Promise<boolean> {
    return bcrypt.compare(senha, hash);
  }

  isHash(valor: string | undefined | null): boolean {
    return typeof valor === 'string' && /^\$2[aby]\$\d{2}\$/.test(valor);
  }
}
