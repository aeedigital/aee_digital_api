import { writeFile } from 'node:fs/promises';
import { mongo } from 'mongoose';
import { TEST_CENTRO_STATUS, TEST_REGIONAL_ID } from '../src/domain/entities/test-regional';

async function main(): Promise<void> {
  const { CENTRO_STATUS_MONGO_DB: dbName, CENTRO_STATUS_MONGO_URI: uri } = process.env;
  const auditPath = process.argv[2];
  if (!uri || !dbName || !auditPath) {
    throw new Error('Informe CENTRO_STATUS_MONGO_URI, CENTRO_STATUS_MONGO_DB e o caminho da auditoria.');
  }

  const client = new mongo.MongoClient(uri);
  try {
    const db = client.db(dbName);
    const regionalId = new mongo.ObjectId(TEST_REGIONAL_ID);
    const regional = await db.collection('regionals').findOne(
      { _id: regionalId },
      { projection: { NOME_REGIONAL: 1 } },
    );
    if (regional?.NOME_REGIONAL?.trim().toUpperCase() !== 'TESTE') {
      throw new Error('Regional Teste não confirmada no banco informado.');
    }

    const centers = db.collection('centros');
    const regionalFilter = { $in: [TEST_REGIONAL_ID, regionalId] };
    const previous = await centers.find(
      { REGIONAL: regionalFilter, STATUS: { $ne: TEST_CENTRO_STATUS } },
      { projection: { STATUS: 1 } },
    ).toArray();
    await writeFile(
      auditPath,
      JSON.stringify({ regionalId: TEST_REGIONAL_ID, previous }, null, 2) + '\n',
      { mode: 0o600, flag: 'wx' },
    );

    const modified = previous.length
      ? (await centers.bulkWrite(previous.map((center) => ({
        updateOne: {
          filter: {
            _id: center._id,
            REGIONAL: regionalFilter,
            STATUS: Object.prototype.hasOwnProperty.call(center, 'STATUS')
              ? { $eq: center.STATUS, $exists: true }
              : { $exists: false },
          },
          update: { $set: { STATUS: TEST_CENTRO_STATUS } },
        },
      })))).modifiedCount
      : 0;
    const remaining = await centers.countDocuments({
      REGIONAL: regionalFilter,
      STATUS: { $ne: TEST_CENTRO_STATUS },
    });
    console.log(`Centros atualizados: ${modified}. Pendências: ${remaining}.`);
    if (remaining) process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const kind = error instanceof Error ? error.name : 'Erro desconhecido';
  console.error(`Falha ao classificar centros de teste (${kind}).`);
  process.exitCode = 1;
});
