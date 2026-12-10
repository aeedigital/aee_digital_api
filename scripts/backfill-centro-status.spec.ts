import { randomUUID } from 'node:crypto';
import { Connection, createConnection } from 'mongoose';
import { CentroSchema } from '../src/centros/schemas/centro.schema';
import { RegionalSchema } from '../src/regionais/schemas/regionais.schema';
import { SummariesSchema } from '../src/summary/schemas/summaries.schema';
import { RegionaisMongoRepository } from '../src/infra/mongo/regionais.mongo.repository';
import { SummariesMongoRepository } from '../src/infra/mongo/summaries.mongo.repository';
import { CentrosMongoRepository } from '../src/infra/mongo/centros.mongo.repository';
import { CacheService } from '../src/services/cache.service';
import { backfillCentroStatus } from './backfill-centro-status';

describe('Backfill do status dos centros no MongoDB', () => {
  let connection: Connection;

  beforeAll(async () => {
    if (!process.env.CENTRO_STATUS_TEST_MONGO_URI) {
      throw new Error('Defina CENTRO_STATUS_TEST_MONGO_URI para um MongoDB de teste.');
    }
    connection = await createConnection(process.env.CENTRO_STATUS_TEST_MONGO_URI, {
      dbName: `centro_status_test_${randomUUID()}`,
      serverSelectionTimeoutMS: 5000,
    }).asPromise();
  });

  afterAll(async () => {
    if (!connection) return;
    try {
      await connection.dropDatabase();
    } finally {
      await connection.close();
    }
  });

  it('inicializa centros sem status e preserva campos e classificações na reexecução', async () => {
    const model = connection.model('Centro', CentroSchema);
    const centros = connection.getClient().db(connection.name).collection('centros');
    const inserted = await centros.insertMany([
      { NOME_CENTRO: 'Legado', TELEFONE: '123', updatedAt: new Date(0) },
      { NOME_CENTRO: 'Classificado', STATUS: 'ATIVO' },
    ]);
    const legacyId = inserted.insertedIds[0];
    const classifiedId = inserted.insertedIds[1];
    const repository = new CentrosMongoRepository(model, {
      set: jest.fn(),
      invalidateModelCache: jest.fn(),
    } as unknown as CacheService);

    await expect(repository.findById(String(legacyId))).resolves.not.toHaveProperty('status');
    await expect(backfillCentroStatus(centros)).resolves.toBe(1);
    await expect(backfillCentroStatus(centros)).resolves.toBe(0);
    await expect(centros.findOne({ _id: legacyId })).resolves.toEqual({
      _id: legacyId,
      NOME_CENTRO: 'Legado',
      TELEFONE: '123',
      updatedAt: new Date(0),
      STATUS: 'PENDENTE',
    });
    await expect(repository.update(String(classifiedId), { nomeCentro: 'Novo nome' }))
      .resolves.toMatchObject({ id: String(classifiedId), status: 'ATIVO' });
    const created = await repository.create({
      funcionamento: {
        segunda: [],
        terca: [],
        quarta: [],
        quinta: [],
        sexta: [],
        sabado: [],
        domingo: [],
      },
      nomeCentro: 'Novo',
      nomeCurto: 'Novo',
      cnpjCentro: '123',
      dataFundacao: '2020-01-01',
      regional: 'r1',
      endereco: 'Rua',
      cep: '00000-000',
      bairro: 'Bairro',
      cidade: 'Cidade',
      estado: 'SP',
      pais: 'BR',
    });
    expect(created.status).toBe('PENDENTE');
    await expect(repository.findById(created.id)).resolves.toMatchObject({ status: 'PENDENTE' });
  });

  it('excludes inactive centers from lists and counters before projecting fields', async () => {
    const db = connection.getClient().db(connection.name);
    const inserted = await db.collection('regionals').insertOne({ NOME_REGIONAL: 'Regional' });
    const regional = String(inserted.insertedId);
    const ids = await db.collection('centros').insertMany([
      { REGIONAL: regional, NOME_CENTRO: 'Legado' },
      { REGIONAL: regional, NOME_CENTRO: 'Integrado', STATUS: 'Integrado' },
      { REGIONAL: regional, NOME_CENTRO: 'Fechado', STATUS: ' Encerrada ' },
      { REGIONAL: regional, NOME_CENTRO: 'Desfiliado', STATUS: 'DESFILIADO' },
    ]);
    const createdAt = new Date('2026-01-15T00:00:00Z');
    await db.collection('summaries').insertMany(
      Object.values(ids.insertedIds).map((id) => ({ CENTRO_ID: String(id), createdAt })),
    );
    const centerModel = connection.model('Centro', CentroSchema);
    const summaryModel = connection.model('Summaries', SummariesSchema);
    const regionalModel = connection.model('Regional', RegionalSchema);
    const cache = { get: jest.fn(), set: jest.fn() } as unknown as CacheService;
    const centros = new CentrosMongoRepository(centerModel, cache);
    const summaries = new SummariesMongoRepository(summaryModel as any, centerModel as any, cache);
    const regionals = new RegionaisMongoRepository(
      regionalModel as any, centerModel as any, summaryModel as any, cache,
    );

    const fields = { regional, fields: 'NOME_CENTRO' };
    const visible = await centros.findAll({ ...fields, includeInactive: false });
    expect(visible.map((center) => center.nomeCentro)).toEqual(['Legado', 'Integrado']);
    await expect(centros.findAll({ ...fields, includeInactive: true })).resolves.toHaveLength(4);

    const dates = { dateFrom: new Date('2026-01-01'), dateTo: new Date('2026-02-01') };
    const total = await db.collection('centros').countDocuments();
    await expect(summaries.stats(dates)).resolves.toEqual({
      totalCentros: total - 2,
      respondedCount: 2,
      eventsByDay: { '2026-01-15': 2 },
    });
    await expect(summaries.stats({ ...dates, includeInactive: true })).resolves.toEqual({
      totalCentros: total,
      respondedCount: 4,
      eventsByDay: { '2026-01-15': 4 },
    });
    await expect(regionals.overview(dates)).resolves.toEqual([
      expect.objectContaining({ id: regional, centrosCount: 2, finalizadosCount: 2 }),
    ]);
    await expect(regionals.overview({ ...dates, includeInactive: true })).resolves.toEqual([
      expect.objectContaining({ id: regional, centrosCount: 4, finalizadosCount: 4 }),
    ]);
  });
});
