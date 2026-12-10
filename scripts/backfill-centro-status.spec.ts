import { randomUUID } from 'node:crypto';
import { Connection, createConnection } from 'mongoose';
import { CentroSchema } from '../src/centros/schemas/centro.schema';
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
});
