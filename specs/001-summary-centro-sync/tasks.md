---
description: "Tarefas para sincronizar dados do centro a partir de uma nova summary"
---

# Tasks: Atualização assíncrona dos dados do centro

**Input**: Design documents from `specs/001-summary-centro-sync/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`

**Tests**: O princípio III da constituição exige testes focados. Os testes de configuração SSM e da história ficam antes das respectivas implementações.

**Organization**: A fase inicial remove segredos do código/configuração e estabelece SSM; depois as tarefas seguem a história de usuário.

## Phase 1: Initial Cleanup - Runtime Secrets

**Purpose**: Migrar segredos runtime para SSM `SecureString` antes de implementar o fluxo assíncrono, sem expor valores no repositório, Terraform state ou ambiente da Lambda.

- [X] T001 [P] Escrever testes em `src/services/parameter-store.service.spec.ts` e `src/services/parameter-store.provisioner.spec.ts` para cache por ambiente de execução, leitura `WithDecryption`, ausência de chamadas SSM em modo local, falha explícita para parâmetros ausentes/acesso negado e bootstrap sem logar valores.
- [X] T002 [P] Inventariar nomes de todos os segredos em `.env.example`, `infra/terraform.tfvars`, `lambda_env` e consumidores de configuração; documentar em `docs/runtime-configuration.md` a hierarquia `/${project}/${environment}/<NAME>` e o mapeamento de `MONGODB_URI`, `LOCATION_UPDATE_TOKEN`, `GEOAPIFY_API_KEY` e demais segredos encontrados, sem registrar valores.
- [X] T003 [P] Adicionar `@aws-sdk/client-ssm` e `@aws-sdk/client-sns` às dependências de `package.json` e atualizar `package-lock.json`; manter o staging de deploy baseado nos manifestos raiz.
- [X] T004 Implementar `ParameterStoreService` em `src/services/parameter-store.service.ts` para ler somente os parâmetros necessários a cada Lambda no cold start, com decriptação e cache em memória; se `PARAMETER_ENVIRONMENT` estiver definido, ausência ou falha no SSM deve interromper o startup sem fallback silencioso.
- [X] T005 Implementar provisionamento/rotação de SecureString em `src/services/parameter-store.provisioner.ts`, `scripts/ssm/bootstrap-runtime-parameters.ts` e `package.json`, recebendo os valores por variáveis de ambiente de um secret manager aprovado, exigindo ambiente explícito e nunca imprimindo nem recebendo valores secretos em argumentos.
- [X] T006 [P] Configurar em `infra/runtime-parameters.tf` acesso mínimo `ssm:GetParameter(s)` para a role da API, limitado aos parâmetros do ambiente, e `kms:Decrypt` para `alias/aws/ssm`; configurar `PARAMETER_ENVIRONMENT` como valor não secreto e deixar a policy da role worker para a tarefa de infraestrutura da US1.
- [X] T007 Carregar `MONGODB_URI` e `LOCATION_UPDATE_TOKEN` em `src/app.factory.ts` antes da inicialização Nest/Mongoose quando `PARAMETER_ENVIRONMENT` estiver definido; ignorar SSM em modo local/Memory e manter `.env` não versionado nesse modo.
- [X] T008 Remover o fallback MongoDB codificado de `src/app.module.ts`, retirar valores secretos de `.env.example`, `infra/terraform.tfvars` e `infra/variables.tf`, e proteger `.dockerignore`, `.eslintignore` e `.terraformignore` contra inclusão de arquivos locais/de segredos.
- [X] T009 Criar/atualizar os parâmetros `SecureString` no ambiente existente usando `scripts/ssm/bootstrap-runtime-parameters.ts` e valores injetados pelo gerenciador seguro; validar somente nomes/tipos, sem buscar ou imprimir valores. Esta operação AWS exige autorização explícita e pode ficar pendente enquanto a implementação local prossegue.

**Checkpoint**: A API carrega parâmetros do SSM antes do bootstrap quando configurada; fallbacks e arquivos locais são protegidos; testes locais não acessam AWS. O provisionamento AWS do T009 é um gate separado de deploy.

---

## Phase 2: Foundational

**Purpose**: Definir o contrato de evento e a proteção de versão que bloqueia processamento fora de ordem.

- [X] T010 [P] Criar o tipo e a validação de runtime do evento `center.summary-refresh.v1` em `src/summary-updates/summary-refresh.event.ts`, alinhados a `specs/001-summary-centro-sync/contracts/center-summary-refresh.event.schema.json`.
- [X] T011 [P] Adicionar a versão aplicada da summary ao domínio, schema Mongo e contrato de repositório em `src/domain/entities/centro.ts`, `src/domain/repositories/centro.repository.ts` e `src/centros/schemas/centro.schema.ts`; manter o campo interno, fora do presenter público.
- [X] T012 [P] Escrever testes de comparação de versões em `src/infra/memory/centros.memory.repository.spec.ts` e `src/infra/mongo/centros.mongo.repository.spec.ts`, cobrindo versão mais nova, repetida e antiga.
- [X] T013 [P] Implementar `applySummaryProfileIfNewer` com comparação atômica de versão nas implementações Mongo e Memory em `src/infra/mongo/centros.mongo.repository.ts` e `src/infra/memory/centros.memory.repository.ts`; invalidar cache após atualização e não alterar dados quando a versão não for mais nova.

**Checkpoint**: O contrato do evento e a persistência idempotente estão prontos para a história de usuário.

---

## Phase 3: User Story 1 - Atualizar o resumo geral do centro (Priority: P1) 🎯 MVP

**Goal**: Depois que uma summary for persistida e o SNS aceitar o evento, atualizar em segundo plano os dados válidos do centro, preservar o contrato HTTP e não expor estado de processamento.

**Independent Test**: Criar uma summary válida com endereço, contatos autorizados e funcionamento diferentes dos atuais; confirmar que `POST /summaries` retorna sem esperar pelo worker, processar o evento SQS e consultar o centro para verificar os campos persistidos. Confirmar também que valores de endereço/funcionamento ausentes são preservados, contatos sem autorização/valor são removidos, uma localização antiga não é confirmada para endereço novo, e `ATENDIMENTOS` continua disponível sem derivar `FUNCIONAMENTO` de summaries antigas.

### Tests for User Story 1

- [X] T014 [P] [US1] Atualizar `src/application/summary/summary.service.spec.ts` para verificar publicação após persistência somente quando `SUMMARY_CENTER_REFRESH_ENABLED` está ativo, ausência de publicação por padrão, erro explícito quando SNS falha, log dos IDs e preservação do evento existente de dashboard.
- [X] T015 [P] [US1] Criar `src/application/summary/summary-centro-refresh.service.spec.ts` para testar extração de endereço/contatos do snapshot, autorização positiva, remoção de contatos inválidos, preservação de endereço/funcionamento ausentes e proteção de versão.
- [X] T016 [P] [US1] Criar `src/application/centros/geocoding.service.spec.ts` para testar endereço insuficiente, falha do provedor, correspondência do endereço retornado e rejeição de resultados com hash obsoleto.
- [X] T017 [P] [US1] Criar `src/summary-updates/summary-updates.lambda.spec.ts` para verificar validação de mensagens, confirmação de registros bem-sucedidos, falhas parciais por registro e retry de geocodificação pendente em evento duplicado.
- [X] T018 [P] [US1] Atualizar `src/application/centros/centros.service.spec.ts` e `src/centros/centro.presenter.spec.ts` para garantir que `FUNCIONAMENTO` vem do Centro persistido, não usa summaries antigas como fallback e mantém `ATENDIMENTOS`.

### Implementation for User Story 1

- [X] T019 [P] [US1] Criar o publicador SNS e seu módulo em `src/infra/aws/summary-refresh.publisher.ts` e `src/infra/aws/summary-refresh.module.ts`, usando `SUMMARY_CENTER_REFRESH_TOPIC_ARN` e `eventId` determinístico por summary.
- [X] T020 [US1] Integrar o publicador ao `SummaryAppService.create` e `SummaryModule` em `src/application/summary/summary.service.ts` e `src/summary/summary.module.ts`; por padrão deixar a sincronização desativada, aguardar somente a confirmação SNS quando ativada, propagar falha após persistência e registrar IDs sem sucesso falso.
- [X] T021 [P] [US1] Implementar `SummaryCentroRefreshService` em `src/application/summary/summary-centro-refresh.service.ts` para carregar a summary persistida mais recente do centro, derivar campos válidos do snapshot e `attendance`, aplicar autorização pública dos contatos e persistir somente pela operação versionada do repositório.
- [X] T022 [US1] Extrair a geocodificação para `src/application/centros/geocoding.service.ts`, reutilizando as verificações de endereço e confirmação de `scripts/geocode-centros.mjs`; atualizar a localização via a salvaguarda de hash existente e permitir retry quando a versão do perfil já foi aplicada, mas a localização ainda está pendente.
- [X] T023 [US1] Criar o módulo e o handler SQS em `src/summary-updates/summary-updates.module.ts` e `src/summary-updates.lambda.ts`; carregar parâmetros SSM antes de abrir MongoDB, processar a summary atual do centro, executar sincronização/geocodificação e retornar `batchItemFailures` para os registros com erro.
- [X] T024 [P] [US1] Remover de `CentrosAppService` a atribuição de `FUNCIONAMENTO` derivada da summary, mantendo a associação de `attendanceSummary` para `ATENDIMENTOS`, em `src/application/centros/centros.service.ts`.
- [X] T025 [US1] Criar o tópico SNS dedicado `center-summary-refresh` e expor seu ARN à Lambda da API em `infra/summary-center-sync-topic.tf` e `infra/main.tf`.
- [X] T026 [US1] Criar a fila SQS Standard de sincronização e sua DLQ, com redrive e `maxReceiveCount` de pelo menos cinco, em `infra/summary-center-sync-queues.tf`.
- [X] T027 [US1] Assinar a fila SQS no tópico SNS com entrega raw e configurar a queue policy para aceitar mensagens somente daquele tópico em `infra/summary-center-sync-subscription.tf`.
- [X] T028 [US1] Criar a Lambda worker e sua role de menor privilégio, conceder `sns:Publish` à API e `ssm:GetParameter(s)` somente aos parâmetros exigidos pelo worker, manter o event source mapping SQS desativado por padrão com `ReportBatchItemFailures`, timeout de visibilidade de pelo menos seis vezes o timeout da Lambda e injeção não secreta de `PARAMETER_ENVIRONMENT` em `infra/summary-center-sync-worker.tf` e `infra/variables.tf`.

**Checkpoint**: A submissão publica o evento, o worker atualiza o Centro de forma idempotente e consultas mantêm o contrato público existente.

---

## Phase 4: Polish, Safe Deployment & Cross-Cutting Concerns

**Purpose**: Validar localmente, criar gates explícitos para implantação no ambiente AWS existente e documentar rollback sem mutações de teste em produção.

- [X] T029 Documentar em `specs/001-summary-centro-sync/quickstart.md` como reconstruir e republicar manualmente o evento a partir de uma summary persistida, incluindo checagem de logs/DLQ e o risco de retry do cliente criar outra summary.
- [X] T030 [P] Criar `scripts/deploy-safety.test.mjs` e o script `test:deploy-safety` em `package.json` para verificar com comandos AWS/Terraform falsos que o deploy padrão não aplica mudanças, planejamento não altera recursos e apply/promoção exigem confirmação explícita e conta-alvo aprovada.
- [X] T031 Refatorar `scripts/deploy.sh` em modos explícitos de plan, apply de plano revisado, deploy candidate, promoção via plano Terraform revisado e rollback; remover `-auto-approve`, exigir confirmação explícita/validação da conta AWS para mutações e manter arquivos de plano fora do repositório.
- [X] T032 Configurar em `infra/main.tf` e `infra/variables.tf` aliases `candidate` e `live` separados para API e worker, exigir como inputs as versões atualmente servidas por `live` antes da primeira aplicação, manter `live` fixado até promoção aprovada e deixar o event source mapping/`SUMMARY_CENTER_REFRESH_ENABLED` desativados por padrão.
- [X] T033 Criar `scripts/smoke/summary-center-candidate.mjs` para validar a conta-alvo, aliases, assinatura SNS-SQS, parâmetros SSM via `DescribeParameters` sem chamar `GetParameter`, saúde da API candidate e validação de evento inválido do worker sem publicar mensagens nem escrever no Mongo.
- [X] T034 Documentar em `docs/runtime-configuration.md` e `specs/001-summary-centro-sync/quickstart.md` a sequência de rollout no ambiente existente: plan revisado, recursos desligados, candidate/read-only checks, aprovação manual para promoção/ativação, métricas a observar e rollback preservando mensagens.
- [X] T035 Executar os testes focados, `npm run test:deploy-safety`, `npm run build` e as validações Terraform descritas em `specs/001-summary-centro-sync/quickstart.md`; corrigir falhas relacionadas à feature e registrar resultados.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Initial Cleanup (Phase 1)**: preparar o loader SSM e remover defaults antes de avançar para o processamento assíncrono. T009 é um gate operacional de deploy; sua execução não bloqueia implementação/testes locais.
- **Foundational (Phase 2)**: depende da limpeza; contrato e versão idempotente bloqueiam a implementação da história.
- **User Story 1 (Phase 3)**: depende da fundação. Os testes são escritos primeiro; implementação pode ser paralelizada apenas onde indicado.
- **Polish e deploy seguro (Phase 4)**: depende da implementação da US1; testes locais, gates de implantação e procedimentos de rollback concluem a entrega.

### User Story Dependencies

- **User Story 1 (P1)**: depende do código/configuração de T001–T008 e da Phase 2. O provisionamento AWS T009 deve ocorrer antes da ativação em produção, não antes dos testes locais.

### Within Initial Cleanup

- T001 e T002 podem ser feitos em paralelo; T003 habilita o cliente SSM de T004/T005.
- T004 e T005 dependem do inventário e dos testes; T006 concede acesso à API.
- T007 conecta o runtime ao loader e depende de T004. T008 remove fallbacks e protege os contextos de build; T009 só popula parâmetros depois do provisionador e IAM, com aprovação e valores disponíveis no gerenciador seguro.
- A rotação atualiza os parâmetros e recicla os ambientes Lambda para renovar o cache por cold start.

### Within User Story 1

- T014–T018 definem primeiro os testes focados em arquivos separados.
- T019 e T021 podem avançar em paralelo após os testes; T020 depende de T019.
- T022 depende da lógica de extração de T021; T023 integra o publicador, processador e geocodificação.
- T024 pode avançar em paralelo com o publicador/processador, após seus testes.
- T025 e T026 criam recursos independentes; T027 depende do tópico e da fila. T028 depende do handler de T023 e da fila de T026.
- T029 depende do contrato de evento e da infraestrutura SNS/SQS; T030 roda após todas as alterações.

### Dependency Graph

```text
T001 + T002 + T003 -> T004, T005
T002 + T003 -> T006
T004 -> T007 -> T008
T005 + T006 + T008 -> T009
T003 -> T010, T011
T011 -> T012 -> T013
T010 + T013 -> T014-T018
T003 + T010 + T014 -> T019 -> T020
T013 + T015 -> T021 -> T022
T020 + T021 + T022 + T017 -> T023
T018 -> T024
T003 -> T025, T026
T025 + T026 -> T027
T023 + T026 + T020 + T025 -> T028
T010 + T027 + T028 -> T029
T030 -> T031
T028 + T031 -> T032 -> T033 -> T034
T001-T034 -> T035
```

### Parallel Opportunities

- Na limpeza, T001 e T002 podem ser escritos em paralelo; T006 pode ser configurada enquanto os testes de runtime são preparados.
- Na fundação, T010 e T011 podem avançar em paralelo; T012 depende de T011.
- Os testes T014–T018 podem ser escritos em paralelo, pois alteram arquivos diferentes.
- Após os testes, T019, T021 e T024 podem ser implementados em paralelo; T020, T022 e T023 seguem as dependências acima.
- T025 (tópico) e T026 (filas) podem ser feitos em paralelo em arquivos Terraform separados; T027 (assinatura SNS→SQS) e T028 (Lambda listener/event source mapping) vêm depois das respectivas dependências.
- T029 e T030 podem avançar em paralelo; T031 só deve ser implementado após os testes de segurança do deploy. T032 depende da infraestrutura da US1 e do deploy explícito; T033 depende dos aliases/gates; T034 documenta o rollout; T035 executa a validação final.

## Parallel Example: User Story 1

```text
T014: Testar publicação e falha SNS em src/application/summary/summary.service.spec.ts
T015: Testar mapeamento de profile em src/application/summary/summary-centro-refresh.service.spec.ts
T016: Testar geocodificação em src/application/centros/geocoding.service.spec.ts
T017: Testar lote SQS em src/summary-updates/summary-updates.lambda.spec.ts
T018: Testar leituras de centro em src/application/centros/centros.service.spec.ts
T025: Criar tópico SNS em infra/summary-center-sync-topic.tf
T026: Criar fila SQS e DLQ em infra/summary-center-sync-queues.tf
T027: Assinar SNS à fila SQS em infra/summary-center-sync-subscription.tf
T028: Criar Lambda listener SQS em infra/summary-center-sync-worker.tf
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir a limpeza SSM e validar que API/testes locais não precisam acessar AWS.
2. Concluir a fundação do contrato e compare-and-set.
3. Escrever os testes focados T014–T018 e verificar que falham antes da implementação.
4. Implementar a US1, incluindo SNS, processamento SQS, atualização do Centro, geocodificação e infraestrutura.
5. Executar T030 sem apontar para AWS ou MongoDB de produção.

### Incremental Delivery

1. Inventariar e migrar segredos para SSM SecureString, configurar IAM mínimo e remover defaults versionados.
2. Entregar a fundação do contrato e compare-and-set da versão.
3. Integrar publicação SNS e confirmar o tratamento explícito de erro após persistência.
4. Integrar worker SQS e sincronização versionada; validar a recuperação de geocodificação pendente.
5. Remover apenas o fallback de `FUNCIONAMENTO`, preservar `ATENDIMENTOS` e validar os contratos HTTP.
6. Finalizar tópico SNS, filas/DLQ, assinatura, Lambda listener e instruções de replay manual; validar o quickstart.
7. Implantar no ambiente existente por etapas: publicar candidate com sincronização desligada, revisar checks read-only, obter aprovação explícita e só então promover aliases/ativar; observar métricas e preservar rollback.
