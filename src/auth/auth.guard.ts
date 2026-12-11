import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PUBLICO } from './decorators';
import { TokenService } from './token.service';
import { EscopoService } from './escopo.service';
import { autorizarLegado } from './policy';
import { ehPerfil } from './roles';

const NOVAS = ['auth', 'v2'];

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly escopo: EscopoService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLICO, [ctx.getHandler(), ctx.getClass()])) return true;

    const req = ctx.switchToHttp().getRequest();
    const caminho = String(req.url || '').split('?')[0].replace(/\/+$/, '') || '/';
    const raiz = caminho.split('/').filter(Boolean)[0] ?? '';
    const cab = String(req.headers?.authorization || '');
    const token = cab.startsWith('Bearer ') ? cab.slice(7).trim() : '';

    // compatibilidade: rotas antigas abertas até o front antigo sair (LEGACY_OPEN_ROUTES=true)
    const legadoAberto = process.env.LEGACY_OPEN_ROUTES === 'true' && !NOVAS.includes(raiz);
    if (!token) {
      if (legadoAberto || raiz === '') return true;
      throw new UnauthorizedException('Faça login para continuar');
    }
    const p = this.tokens.verify(token);
    if (!ehPerfil(p.perfil)) throw new UnauthorizedException('Sessão inválida');
    req.usuario = { sub: p.sub, perfil: p.perfil, grupos: p.grupos, escopo: p.escopo };

    if (NOVAS.includes(raiz)) return true; // /v2 confere o escopo no serviço
    const ok = await autorizarLegado(
      req.usuario,
      { metodo: req.method, caminho, query: req.query || {}, corpo: req.body || {} },
      this.escopo,
    );
    if (!ok) throw new ForbiddenException('Sem permissão para esta operação');
    return true;
  }
}
