import { NestFastifyApplication } from '@nestjs/platform-fastify';

process.env.BCRYPT_COST = '4';

describe('API v2 ponta a ponta (memória)', () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    process.env.PERSISTENCE_DRIVER = 'memory';
    process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
    delete process.env.LEGACY_OPEN_ROUTES;
    const { createApp } = await import('../app.factory');
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => { await app?.close(); });

  const chamar = (method: any, url: string, payload?: any, token?: string) =>
    app.inject({ method, url, payload, headers: token ? { authorization: 'Bearer ' + token } : {} });

  it('sem token: 401 em /v2 e nas rotas antigas; /passes não vaza senha', async () => {
    expect((await chamar('GET', '/v2/centros/x/revisao')).statusCode).toBe(401);
    expect((await chamar('GET', '/passes')).statusCode).toBe(401);
    expect((await chamar('GET', '/centros')).statusCode).toBe(401);
  });

  it('lista pública de centros abre sem token e não traz dados de pessoas', async () => {
    const r = await chamar('GET', '/publico/centros');
    expect(r.statusCode).toBe(200);
    expect(Array.isArray(r.json())).toBe(true);
    expect(JSON.stringify(r.json())).not.toMatch(/E-?MAIL|CELULAR|\"pass\"/i);
  });

  it('login errado 401; token adulterado 401; corpo incompleto 400', async () => {
    expect((await chamar('POST', '/auth/login', { usuario: 'x', senha: 'y' })).statusCode).toBe(401);
    expect((await chamar('GET', '/v2/centros/x/revisao', undefined, 'lixo')).statusCode).toBe(401);
    expect((await chamar('POST', '/auth/login', { usuario: 'x' })).statusCode).toBe(400);
  });

  it('presidente entra, abre o próprio centro (200), não abre outro (403) e não lê /passes (403)', async () => {
    const { PasswordService } = await import('../auth/password.service');
    const { AuthService } = await import('../auth/auth.service');
    const { EntregasService } = await import('./entregas.service');
    // memória: cada módulo tem a sua cópia dos repositórios; pega as mesmas que o código usa
    const passes: any = (app.get(AuthService, { strict: false }) as any).passes;
    const entregas: any = app.get(EntregasService, { strict: false });
    const centros: any = entregas.centros;
    const info: any = entregas.cadastroInfo;
    await info.create({ startDate: '19/01/2026', endDate: '13/04/2026', formId: 'f', isActive: true });
    const meu = await centros.create({ nomeCentro: 'Meu', nomeCurto: 'Meu', regional: 'r1' });
    const outro = await centros.create({ nomeCentro: 'Outro', nomeCurto: 'Outro', regional: 'r1' });
    await passes.create({ user: 'casa', pass: await new PasswordService().hash('senha-certa'), scopeId: meu.id, groups: ['presidente'] });
    const login = await chamar('POST', '/auth/login', { usuario: 'casa', senha: 'senha-certa' });
    expect(login.statusCode).toBe(201);
    const { token, ...resto } = login.json();
    expect(JSON.stringify(resto)).not.toContain('senha-certa');
    expect((await chamar('GET', `/v2/centros/${meu.id}/revisao`, undefined, token)).statusCode).toBe(200);
    expect((await chamar('GET', `/v2/centros/${outro.id}/revisao`, undefined, token)).statusCode).toBe(403);
    expect((await chamar('GET', '/passes', undefined, token)).statusCode).toBe(403);
    expect((await chamar('GET', `/centros/${outro.id}`, undefined, token)).statusCode).toBe(403);
  });
});
