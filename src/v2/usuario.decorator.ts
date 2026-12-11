import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';

export const UsuarioAtual = createParamDecorator((_d: unknown, ctx: ExecutionContext) => {
  const u = ctx.switchToHttp().getRequest().usuario;
  if (!u) throw new UnauthorizedException('Faça login para continuar');
  return u;
});
