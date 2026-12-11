import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { TEST_REGIONAL_ID } from '../src/domain/entities/test-regional';
import { CentrosAppService } from '../src/application/centros/centros.service';

describe('Visibilidade dos centros de teste (e2e)', () => {
  let app: NestFastifyApplication;
  let demoId: string;
  const previousDriver = process.env.PERSISTENCE_DRIVER;

  beforeAll(async () => {
    process.env.PERSISTENCE_DRIVER = 'memory';
    const { createApp } = await import('../src/app.factory');
    const { CentrosModule } = await import('../src/centros/centros.module');
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    const centers = app.select(CentrosModule).get(CentrosAppService, { strict: true });
    const fixture = {
      funcionamento: { segunda: [], terca: [], quarta: [], quinta: [], sexta: [], sabado: [], domingo: [] },
      nomeCentro: 'Centro', nomeCurto: 'Centro', cnpjCentro: '', dataFundacao: '',
      endereco: '', cep: '', bairro: '', cidade: '', estado: '', pais: '',
    };
    await centers.create({ ...fixture, regional: 'operacional' });
    demoId = (await centers.create({ ...fixture, regional: TEST_REGIONAL_ID })).id;
  });

  afterAll(async () => {
    await app?.close();
    if (previousDriver === undefined) delete process.env.PERSISTENCE_DRIVER;
    else process.env.PERSISTENCE_DRIVER = previousDriver;
  });

  it('includes test centers only when explicitly requested', async () => {
    const visible = await app.inject('/centros?includeTest=true');
    expect(visible.json().map((item: { _id: string }) => item._id)).toContain(demoId);
    const ordinary = await app.inject('/centros?includeInactive=true');
    expect(ordinary.json().map((item: { _id: string }) => item._id)).not.toContain(demoId);
    expect((await app.inject(`/centros/${demoId}`)).statusCode).toBe(404);
    expect((await app.inject(`/centros/${demoId}?includeTest=true`)).json()).toMatchObject({
      _id: demoId,
      STATUS: 'TESTE',
    });
  });
});
