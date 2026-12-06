// Troca as senhas em texto puro da coleção "passes" por hash bcrypt.
// Padrão: simulação (não grava). Para gravar: DRY_RUN=false MONGODB_URI=... node scripts/migrar-senhas.mjs
// Rode SÓ depois que o front antigo sair do ar (ele compara a senha em texto puro).
import { MongoClient } from 'mongodb';
import bcrypt from 'bcryptjs';

const uri = process.env.MONGODB_URI;
if (!uri) { console.error('Defina MONGODB_URI'); process.exit(1); }
const dry = process.env.DRY_RUN !== 'false';
const ehHash = (v) => typeof v === 'string' && /^\$2[aby]\$\d{2}\$/.test(v);

const cliente = await MongoClient.connect(uri);
try {
  const passes = cliente.db().collection('passes');
  let total = 0, aMigrar = 0, vazias = 0;
  for await (const p of passes.find({}, { projection: { pass: 1 } })) {
    total++;
    if (!p.pass) { vazias++; continue; }
    if (ehHash(p.pass)) continue;
    aMigrar++;
    if (!dry) await passes.updateOne({ _id: p._id }, { $set: { pass: await bcrypt.hash(p.pass, 12) } });
  }
  console.log(`${dry ? '[simulação] ' : ''}usuários: ${total} | a migrar: ${aMigrar} | sem senha: ${vazias}`);
} finally {
  await cliente.close();
}
