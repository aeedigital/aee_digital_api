import { parseArgs } from 'node:util';

const DEFAULT_FORM_ID = '655d1d52e88893fbf20e6e00';

async function main() {
  const { values: options } = parseArgs({
    options: {
      'api-url': { type: 'string' },
      'form-id': { type: 'string' },
      send: { type: 'boolean' },
      'include-existing': { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });

  if (options.help) {
    console.log(`node scripts/submit-center-summaries.mjs --api-url URL [--form-id ID] [--send] [--include-existing]

Por padrão, simula o envio para centros sem summary no formulário ${DEFAULT_FORM_ID}.
Use --form-id para selecionar outro formulário.
Use --send para gravar e --include-existing para reenviar também centros com summary.`);
    return;
  }

  if (!options['api-url']) throw new Error('Informe --api-url.');
  const apiUrl = new URL(options['api-url']);
  if (!['http:', 'https:'].includes(apiUrl.protocol) || apiUrl.search || apiUrl.hash) {
    throw new Error('Informe uma URL HTTP(S) da API sem query string ou fragmento.');
  }
  const baseUrl = apiUrl.href.replace(/\/+$/, '');

  async function request(route, body) {
    const response = await fetch(`${baseUrl}/${route}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (body) {
      await response.body?.cancel();
      return;
    }
    const items = await response.json();
    if (!Array.isArray(items)) throw new Error(`Resposta inesperada de GET /${route}.`);
    return items;
  }

  const [forms, centers] = await Promise.all([
    request('forms?fields=NAME%2CVERSION%2CcreatedAt'),
    request('centros?fields=_id'),
  ]);
  const formId = options['form-id'] ?? DEFAULT_FORM_ID;
  const form = forms.find((item) => item._id === formId);
  if (!form) throw new Error(`Formulário ${formId} não encontrado. Confira --form-id.`);

  const centerIds = new Set(centers.map((center) => center._id));
  if (centerIds.has(undefined) || centerIds.has(null) || centerIds.has('')) {
    throw new Error('A API retornou um centro sem ID.');
  }

  const existing = new Set();
  if (!options['include-existing']) {
    const query = new URLSearchParams({ FORM_ID: form._id, fields: 'CENTRO_ID' });
    const summaries = await request(`summaries?${query}`);
    for (const summary of summaries) {
      if (!summary.CENTRO_ID) throw new Error('A API retornou um summary sem CENTRO_ID.');
      existing.add(summary.CENTRO_ID);
    }
  }

  const pending = [...centerIds].filter((id) => !existing.has(id));
  console.log(`${options.send ? 'Envio' : 'Simulação'} para ${form.NAME || 'formulário'} (${form._id}).`);
  console.log(`${centerIds.size} centros, ${pending.length} para enviar e ${centerIds.size - pending.length} já enviados.`);
  if (!options.send) return;

  let failed = 0;
  for (const id of pending) {
    try {
      await request('summaries', { FORM_ID: form._id, CENTRO_ID: id });
    } catch (error) {
      failed++;
      console.error(`Centro ${id}: ${error.message}`);
    }
  }
  console.log(`${pending.length - failed} envios confirmados e ${failed} falhas.`);
  if (failed) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
