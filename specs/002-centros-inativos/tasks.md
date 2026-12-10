---
description: "Tarefas para persistir o status temporário dos centros"
---

# Tarefas — Centros inativos

**Entradas** — [spec.md](spec.md) e [plan.md](plan.md)

**Escopo executável** — RF-01, RF-06, RF-08 e CS-00 para a inicialização do status.

## Fase 1 — Modelo e persistência

- [X] T001 Definir o campo de domínio `status` e o valor temporário `PENDENTE` em `src/domain/entities/centro.ts`, considerando registros legados sem o campo.
- [X] T002 [P] Mapear `STATUS` no schema e no repositório em `src/centros/schemas/centro.schema.ts` e `src/infra/mongo/centros.mongo.repository.ts`. Cobrir leitura, escrita e preservação em atualizações parciais em `src/infra/mongo/repositories.spec.ts` e no teste de integração T006.
- [X] T003 [P] Aplicar o status inicial no fluxo de criação do repositório Memory em `src/infra/memory/centros.memory.repository.ts` e cobrir a preservação dos valores já definidos em `src/infra/memory/centros.memory.repository.spec.ts`.
- [X] T004 [P] Aplicar `PENDENTE` na criação quando faltar status em `src/application/centros/centros.service.ts` e verificar a criação com e sem status informado internamente em `src/application/centros/centros.service.spec.ts`.

## Fase 2 — Inicialização dos centros existentes

- [X] T005 Preparar a atualização idempotente de centros Mongo sem `STATUS` em `scripts/backfill-centro-status.ts`. Restringir a atualização ao campo de status e condicionar a escrita à ausência do campo.
- [X] T006 Verificar a primeira execução e a reexecução em Mongo de teste. Cobrir registros sem status e com status preenchido, preservando IDs e demais dados, em `scripts/backfill-centro-status.spec.ts`.

## Fase 3 — Verificação

- [X] T007 Verificar que centros pendentes e legados continuam visíveis e que o contrato público de centros permanece compatível em `test/centros.e2e-spec.ts`.
- [X] T008 Rodar os testes focados dos repositórios, serviço e fluxo HTTP de centros, além de `npm run build`. Usar Memory e um Mongo de teste conforme a suíte, conforme os comandos de `specs/002-centros-inativos/quickstart.md`.

## Dependências e ordem

T002 a T004 podem avançar em paralelo após T001. T005 depende de T002, e T006 depende de T005. T007 valida a integração após a Fase 1. T008 encerra a entrega após T006 e T007.

## Trabalho posterior

- **US1** — Implementar e testar a visibilidade em centros, summaries, respostas e consultas regionais, inclusive paginação, contagens e consultas por ID.
- **US2** — Definir identidade, permissão e escopo. Implementar e testar validação de `includeInactive`, autorização antes do cache, isolamento e invalidação. Confirmar a política dos indicadores antes de mudar agregações.
- **US3** — Após receber o Excel, conciliar registros com IDs persistidos e implementar simulação, aplicação condicional, auditoria e reversão. Validar ambiguidades, reexecução, conflitos e preservação de vínculos.
