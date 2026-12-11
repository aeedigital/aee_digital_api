import { HttpException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { LoginThrottle } from './login-throttle';
import { PassesMemoryRepository } from '../infra/memory/passes.memory.repository';

process.env.BCRYPT_COST = '4'; // testes rápidos; produção usa 12
jest.setTimeout(20000);

describe('AuthService', () => {
  let repo: PassesMemoryRepository;
  let passwords: PasswordService;
  let tokens: TokenService;
  let service: AuthService;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
    repo = new PassesMemoryRepository();
    passwords = new PasswordService();
    tokens = new TokenService();
    service = new AuthService(repo, passwords, tokens, new LoginThrottle());
  });

  it('entra com hash válido e devolve token sem a senha', async () => {
    const p = await repo.create({
      user: 'casa1',
      pass: await passwords.hash('certa123'),
      scopeId: 'c1',
      groups: ['presidente'],
    });
    const r: any = await service.login('casa1', 'certa123', '1.1.1.1');
    expect(r.perfil).toBe('presidente');
    expect(r.escopo).toBe('c1');
    expect(r.passId).toBe(p.id);
    expect(JSON.stringify(r)).not.toContain('certa123');
    expect(r.pass).toBeUndefined();
    expect(tokens.verify(r.token).sub).toBe(p.id);
  });

  it('escopo "*" vira indefinido e vale o perfil de maior prioridade', async () => {
    await repo.create({ user: 'adm', pass: await passwords.hash('x12345'), scopeId: '*', groups: ['coord_regional', 'admin'] });
    const r = await service.login('adm', 'x12345', 'ip');
    expect(r.perfil).toBe('admin');
    expect(r.escopo).toBeUndefined();
  });

  it('senha errada ou usuário inexistente dá 401 com a mesma mensagem', async () => {
    await repo.create({ user: 'casa1', pass: await passwords.hash('certa123'), scopeId: 'c1', groups: ['presidente'] });
    const a = await service.login('casa1', 'errada', 'ip').catch((e) => e);
    const b = await service.login('ninguem', 'errada', 'ip').catch((e) => e);
    expect(a).toBeInstanceOf(UnauthorizedException);
    expect(b).toBeInstanceOf(UnauthorizedException);
    expect(a.message).toBe(b.message);
  });

  it('senha antiga em texto puro entra uma vez e é trocada por hash', async () => {
    process.env.HASH_ON_LOGIN = 'true';
    const p = await repo.create({ user: 'velha', pass: 'abc12345', scopeId: 'c2', groups: ['presidente'] });
    await service.login('velha', 'abc12345', 'ip');
    const salvo = await repo.findById(p.id);
    expect(salvo!.pass).not.toBe('abc12345');
    expect(passwords.isHash(salvo!.pass)).toBe(true);
    await expect(service.login('velha', 'abc12345', 'ip')).resolves.toBeDefined();
  });

  it('sem HASH_ON_LOGIN a senha antiga continua em texto puro (front antigo ainda ativo)', async () => {
    delete process.env.HASH_ON_LOGIN;
    const p = await repo.create({ user: 'velha2', pass: 'abc12345', scopeId: 'c2', groups: ['presidente'] });
    await service.login('velha2', 'abc12345', 'ip');
    expect((await repo.findById(p.id))!.pass).toBe('abc12345');
  });

  it('usuário sem grupo reconhecido não entra', async () => {
    await repo.create({ user: 'sem', pass: await passwords.hash('x12345'), scopeId: 'c', groups: ['outro'] });
    await expect(service.login('sem', 'x12345', 'ip')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('6ª falha seguida do mesmo usuário dá 429', async () => {
    await repo.create({ user: 'casa1', pass: await passwords.hash('certa123'), scopeId: 'c1', groups: ['presidente'] });
    for (let i = 0; i < 5; i++) await service.login('casa1', 'errada', 'ip').catch(() => null);
    const e: any = await service.login('casa1', 'certa123', 'ip').catch((x) => x);
    expect(e).toBeInstanceOf(HttpException);
    expect(e.getStatus()).toBe(429);
  });
});

describe('TokenService', () => {
  beforeEach(() => { process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!'; });
  it('rejeita token adulterado, expirado e lixo com 401', () => {
    const t = new TokenService();
    const ok = t.sign({ sub: '1', perfil: 'admin', grupos: ['admin'] });
    expect(() => t.verify(ok + 'x')).toThrow(UnauthorizedException);
    expect(() => t.verify('lixo')).toThrow(UnauthorizedException);
    const velho = t.sign({ sub: '1', perfil: 'admin', grupos: ['admin'] }, -10);
    expect(() => t.verify(velho)).toThrow(UnauthorizedException);
  });
  it('recusa subir sem segredo forte', () => {
    process.env.JWT_SECRET = 'curto';
    expect(() => new TokenService().sign({ sub: '1', perfil: 'admin', grupos: [] })).toThrow();
  });
});
