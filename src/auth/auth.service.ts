import { HttpException, HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { PASS_REPOSITORY } from '../domain/repositories/repository.tokens';
import { PassRepository } from '../domain/repositories/pass.repository';
import { PasswordService } from './password.service';
import { TokenService, VALIDADE_PADRAO_S } from './token.service';
import { LoginThrottle } from './login-throttle';
import { perfilPrincipal } from './roles';

const MENSAGEM = 'Usuário ou senha inválidos';

const iguaisEmTempoConstante = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

@Injectable()
export class AuthService {
  constructor(
    @Inject(PASS_REPOSITORY) private readonly passes: PassRepository,
    private readonly senhas: PasswordService,
    private readonly tokens: TokenService,
    private readonly throttle: LoginThrottle,
  ) {}

  async login(usuario: string, senha: string, ip: string) {
    if (this.throttle.bloqueado(usuario, ip)) {
      throw new HttpException('Muitas tentativas. Aguarde alguns minutos.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const [pass] = await this.passes.findAll({ user: usuario });
    const certa = pass ? await this.conferir(pass.id, pass.pass, senha) : false;
    const perfil = pass ? perfilPrincipal(pass.groups) : undefined;
    if (!pass || !certa || !perfil) {
      this.throttle.falhou(usuario, ip);
      throw new UnauthorizedException(MENSAGEM);
    }
    this.throttle.ok(usuario);
    const escopo = pass.scopeId && pass.scopeId !== '*' ? pass.scopeId : undefined;
    const token = this.tokens.sign({ sub: pass.id, perfil, grupos: pass.groups, escopo });
    // registrar o último acesso é um extra: se o banco estiver somente leitura, o login continua valendo
    await this.passes.update(pass.id, { lastLogged: new Date() }).catch(() => undefined);
    return {
      token,
      expiraEm: new Date(Date.now() + VALIDADE_PADRAO_S * 1000).toISOString(),
      perfil,
      grupos: pass.groups,
      escopo,
      passId: pass.id,
    };
  }

  // aceita hash; se ainda estiver em texto puro (legado), confere e já troca por hash
  private async conferir(id: string, guardada: string, senha: string): Promise<boolean> {
    if (typeof guardada !== 'string' || !guardada) return false;
    if (this.senhas.isHash(guardada)) return this.senhas.verify(senha, guardada);
    if (!iguaisEmTempoConstante(guardada, senha)) return false;
    // só troca por hash quando o front antigo já saiu do ar (ele ainda compara texto puro)
    if (process.env.HASH_ON_LOGIN === 'true') {
      await this.passes.update(id, { pass: await this.senhas.hash(senha) });
    }
    return true;
  }
}
