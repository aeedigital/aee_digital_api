import { mongo } from 'mongoose';
import { PENDING_CENTRO_STATUS } from '../src/domain/entities/centro';

export async function backfillCentroStatus(centros: mongo.Collection): Promise<number> {
  const { modifiedCount } = await centros.updateMany(
    { STATUS: { $exists: false } },
    { $set: { STATUS: PENDING_CENTRO_STATUS } },
  );
  return modifiedCount;
}

async function main(): Promise<void> {
  const uri = process.env.CENTRO_STATUS_MONGO_URI;
  const dbName = process.env.CENTRO_STATUS_MONGO_DB;
  if (!uri || !dbName) {
    console.error('Defina CENTRO_STATUS_MONGO_URI e CENTRO_STATUS_MONGO_DB.');
    process.exitCode = 1;
    return;
  }

  const client = new mongo.MongoClient(uri);
  try {
    await client.connect();
    const count = await backfillCentroStatus(client.db(dbName).collection('centros'));
    console.log(`Centros atualizados: ${count}`);
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const detail = error instanceof Error ? ` (${error.name})` : '';
    console.error(`Falha ao inicializar o status dos centros${detail}.`);
    process.exitCode = 1;
  });
}
