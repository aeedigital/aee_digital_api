// Sobe a API só com dados em memória e um pequeno conjunto de exemplo, para testar o front novo
// sem tocar no banco. Uso:  PERSISTENCE_DRIVER=memory JWT_SECRET=<32+ caracteres> npx ts-node scripts/dev-memoria.ts
// Usuários (senha igual ao usuário + "123"): admin, coord, casa
import { createApp } from '../src/app.factory';
import { AuthService } from '../src/auth/auth.service';
import { PasswordService } from '../src/auth/password.service';
import { EntregasService } from '../src/v2/entregas.service';
import { carregarComDados } from '../src/v2/regras/regras';

async function main() {
  process.env.PERSISTENCE_DRIVER = 'memory';
  process.env.CORS_ORIGINS = process.env.CORS_ORIGINS || 'http://localhost:4173,http://127.0.0.1:4173';
  const app = await createApp();
  await app.init();
  const passes: any = (app.get(AuthService, { strict: false }) as any).passes;
  const entregas: any = app.get(EntregasService, { strict: false });
  const { centros, regionais, cadastroInfo } = entregas;
  const hash = new PasswordService();
  const r1 = await regionais.create({ nomeRegional: 'REGIONAL EXEMPLO', pais: 'Brasil', coordenadorId: 'coord' });
  const c1 = await centros.create({ nomeCentro: 'Centro Espírita Exemplo', nomeCurto: 'Exemplo', regional: r1.id });
  await centros.create({ nomeCentro: 'Centro Espírita Vizinho', nomeCurto: 'Vizinho', regional: r1.id });
  const hoje = new Date();
  await cadastroInfo.create({ startDate: `01/01/${hoje.getFullYear()}`, endDate: `31/03/${hoje.getFullYear()}`, formId: 'f', isActive: true });
  // cadastro do ano anterior, para a revisão abrir preenchida (dados fictícios do gerador do protótipo)
  const exemplo = carregarComDados().gerarBase(1);
  const anterior = exemplo.entregas.find((e: any) => e.centroId === exemplo.centros[0].id && e.ano === 2025);
  const respostas = JSON.parse(JSON.stringify(anterior.respostas));
  respostas.centro.valores = { ...respostas.centro.valores, regional: r1.id, nome: c1.nomeCentro, apelido: c1.nomeCurto };
  await (entregas as any).store.salvarEntrega({ centroId: c1.id, ano: hoje.getFullYear() - 1, entregueEm: `${hoje.getFullYear() - 1}-02-10`, respostas, analise: null, origem: 'revisao' });
  const mk = async (user: string, scopeId: string, groups: string[]) =>
    passes.create({ user, pass: await hash.hash(user + '123'), scopeId, groups });
  await mk('admin', '*', ['admin']);
  await mk('coord', r1.id, ['coord_regional']);
  await mk('casa', c1.id, ['presidente']);
  await app.listen(Number(process.env.PORT) || 5001, '127.0.0.1');
  console.log('API de exemplo em http://127.0.0.1:' + (process.env.PORT || 5001) + ' (usuários: admin, coord, casa)');
}
main();
