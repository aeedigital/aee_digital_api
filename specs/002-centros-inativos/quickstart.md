# Quickstart — Validar o status temporário dos centros

## Entrega inicial

O teste de integração cria um banco temporário em uma instância Mongo de teste. Ele verifica a criação, a leitura de legados, a inicialização e sua reexecução, além da preservação de um status já preenchido.

```bash
npm test -- --runInBand --runTestsByPath \
  src/application/centros/centros.service.spec.ts \
  src/infra/memory/centros.memory.repository.spec.ts \
  src/infra/mongo/repositories.spec.ts
PERSISTENCE_DRIVER=memory npm run test:e2e -- --runInBand --runTestsByPath test/centros.e2e-spec.ts
CENTRO_STATUS_TEST_MONGO_URI=mongodb://127.0.0.1:27017 \
  npm test -- --runInBand --rootDir . --roots scripts --runTestsByPath scripts/backfill-centro-status.spec.ts
npm run build
```

Para inicializar centros existentes, rodar o script com URI e banco explícitos. O exemplo usa um banco local de teste. Uma segunda execução sobre os mesmos dados retorna zero alterações.

```bash
CENTRO_STATUS_MONGO_URI=mongodb://127.0.0.1:27017 \
  CENTRO_STATUS_MONGO_DB=aee_status_test \
  npx ts-node scripts/backfill-centro-status.ts
```

## Validação das etapas posteriores

1. Consultar listagem padrão: ativos, pendentes e legados sem status aparecem; desfiliados e encerrados não aparecem; paginação e totais contam somente os visíveis.
2. Consultar diretamente centro oculto, summary associado e answer associado sem parâmetro: cada chamada retorna 404.
3. Enviar `includeInactive=invalid`: 400. Enviar `includeInactive=true` sem identidade: 401; com identidade sem permissão: 403.
4. Com permissão e escopo válidos, `includeInactive=true` inclui registros históricos dentro do escopo. Repetir sem permissão após a consulta autorizada continua retornando 403; a resposta não pode vir do cache privilegiado.
5. Comparar drivers Mongo e Memory para filtros, ordenação, paginação, summaries mais recentes, listas regionais e answers.
6. Para indicadores, comparar população elegível nos eventos, respondedCount e totalCentros, após a política de relatório histórico ser decidida.
7. Rodar simulação read-only do lote: cada linha mostra correspondência, ID, situação atual e proposta; linhas ambíguas/ausentes ficam pendentes. Só em ambiente de teste, aplicar, repetir para comprovar zero novas alterações e reverter após verificar detecção de concorrência.
