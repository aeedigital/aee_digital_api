# Quickstart: validar centros inativos

## Pré-requisitos

- Node e dependências definidos pelo projeto instalados.
- Para validação local, definir `PERSISTENCE_DRIVER=memory` ou apontar explicitamente para uma instância Mongo de teste. Não usar URI de produção.
- Fixture com centros ativo, legado sem situação, desfiliado e encerrado; summaries e answers associados.
- Para cenários autorizados, identidade de teste emitida pelo mecanismo de autenticação que vier a ser aprovado. Esse mecanismo é um bloqueio ainda pendente.

## Cenários HTTP esperados

1. Consultar listagem padrão: ativos e legados aparecem; desfiliados e encerrados não aparecem; paginação e totais contam somente os visíveis.
2. Consultar diretamente centro oculto, summary associado e answer associado sem parâmetro: cada chamada retorna 404.
3. Enviar `includeInactive=invalid`: 400. Enviar `includeInactive=true` sem identidade: 401; com identidade sem permissão: 403.
4. Com permissão e escopo válidos, `includeInactive=true` inclui registros históricos dentro do escopo. Repetir sem permissão após a consulta autorizada continua retornando 403; a resposta não pode vir do cache privilegiado.
5. Comparar drivers Mongo e Memory para filtros, ordenação, paginação, summaries mais recentes, listas regionais e answers.
6. Para indicadores, comparar população elegível nos eventos, respondedCount e totalCentros, após a política de relatório histórico ser decidida.
7. Rodar simulação read-only do lote: cada linha mostra correspondência, ID, situação atual e proposta; linhas ambíguas/ausentes ficam pendentes. Só em ambiente de teste, aplicar, repetir para comprovar zero novas alterações e reverter após verificar detecção de concorrência.

## Comandos do projeto

```bash
PERSISTENCE_DRIVER=memory npm run start:dev
npm run test -- --runInBand
npm run test:e2e -- --runInBand
npm run build
```

Executar primeiro os testes focados dos serviços e repositórios alterados; usar as suítes completas somente conforme necessário. O lote de produção exige relatório conciliado revisado e procedimento operacional separado.

Veja [contrato HTTP](contracts/http-behavior.md) e [modelo de dados](data-model.md).
