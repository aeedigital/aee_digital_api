# Implementation Plan: Atualização assíncrona dos dados do centro

**Branch**: `feature/update-centro-info` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

**Input**: Atualizar o registro geral do centro após aceitar uma nova summary.

## Summary

Após persistir uma summary, a API confirma o recebimento sem aguardar o processamento do centro. Um evento sem dados pessoais seguirá por SNS para uma fila SQS assinada e será consumido por uma Lambda de trabalho. O worker lê a summary persistida, atualiza os campos do centro e recalcula a localização geográfica. As consultas de centro passam a usar o funcionamento persistido; summaries antigas não serão usadas como fallback e não haverá preenchimento retroativo.

## Technical Context

**Language/Version**: TypeScript 5.9, Node.js 20.x

**Primary Dependencies**: NestJS 11, Fastify 5, Mongoose 8, AWS SDK v3 SQS (installed); add SNS and SSM clients for topic publication and runtime secret retrieval

**Storage**: MongoDB via Mongoose in production; in-memory repositories for tests; SNS topic and SQS queues in AWS; AWS Systems Manager Parameter Store `SecureString` for runtime secrets

**Testing**: Jest unit/e2e tests with Memory persistence and mocked AWS/geocoding clients, Nest build, Terraform validation, read-only smoke checks before production activation

**Target Platform**: API Gateway + HTTP Lambda; separate Lambda handler for SQS events; AWS resources managed with Terraform

**Project Type**: Backend web service

**Performance Goals**: Summary submission returns after persistence and event handoff, without waiting for center updates or geocoding. No numeric latency or throughput target is specified.

**Constraints**: Preserve the summary response contract; no user-queryable processing status; no retroactive functionality backfill or summary fallback; keep processing idempotent and prevent stale summaries from overwriting newer center data; do not include contact/address PII in event messages. Use operational replay rather than a transactional outbox if SNS publication fails after summary persistence. Read production secrets from SSM `SecureString` at Lambda startup, cache in the execution environment, and never place secret values in Terraform state or Lambda environment variables.

**Scale/Scope**: One center profile per accepted summary; public phone/site updates require positive disclosure authorization; contact, address, functionality and geolocation fields are synchronized; legacy center data is not backfilled.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Status | Evidence |
|---|---|---|
| Preserve public API contracts | PASS | Summary response shape remains unchanged; source and eventual freshness changes for center data are explicit in the spec. |
| Respect layered architecture | PASS | Business mapping stays in application services; AWS and Mongo details stay in infrastructure. |
| Verify behavior with focused tests | PASS | Plan includes mocked service/repository/worker tests, build, Terraform validation, and gated read-only checks. |
| Protect data and runtime boundaries | PASS | Event carries identifiers/version only; runtime secrets use SSM SecureString with scoped IAM and are excluded from Terraform state and Lambda environment variables. |
| Keep changes small and failures explicit | PASS | Existing summary/centro modules are extended; processing failures are surfaced operationally, without a user status endpoint. |

**Gate result**: PASS. No constitution violations require an exception.

## Project Structure

### Documentation

```text
specs/001-summary-centro-sync/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code

```text
src/
├── application/
│   ├── summary/                 # Summary creation and derived data
│   └── centros/                 # Centro reads/updates and location guard
├── summary/                     # HTTP controller, DTOs, snapshots
├── centros/                     # HTTP controller, schema, presenter
├── dashboard-projections/       # Existing direct SQS publishing pattern
├── infra/
│   ├── mongo/
│   └── memory/
├── services/
│   └── parameter-store.service.ts # Cold-start secret loading and cache
├── lambda.ts                    # Existing HTTP/Fastify Lambda handler
├── summary-updates/             # SQS worker module
└── summary-updates.lambda.ts    # Separate SQS Lambda entrypoint

infra/
└── main.tf                      # API and new SNS/SQS/worker resources

scripts/
├── ssm/                         # Secure Parameter Store bootstrap/rotation tooling
└── smoke/                       # Read-only candidate release checks

test/
└── *.e2e-spec.ts                # Existing HTTP e2e suite
```

**Runtime secrets**: Store `MONGODB_URI`, `LOCATION_UPDATE_TOKEN`, `GEOAPIFY_API_KEY`, and any other sensitive Lambda runtime values as SSM `SecureString` parameters under `/${project}/${environment}/<NAME>`, encrypted with the AWS-managed `alias/aws/ssm` key. Load only the parameters required by each Lambda at cold start with decryption, cache them in that execution environment, and fail startup if a required parameter is missing or access is denied. Local development continues to use untracked `.env` values when `PARAMETER_ENVIRONMENT` is unset. Terraform manages only parameter names and narrowly scoped IAM permissions; a separate bootstrap/rotation workflow writes values so they do not enter Terraform state.

**Structure Decision**: Keep the current NestJS API and its HTTP-only Lambda handler. Add an SQS-specific worker entrypoint and application module, reusing the existing domain repositories and center location validation. Define the topic, subscription queue, dead-letter queue, event source mapping, and worker permissions in Terraform. Keep `ATENDIMENTOS` summary presentation behavior separate from the persisted `FUNCIONAMENTO` field. If SNS publication fails after summary persistence, return a non-success response and log identifiers for operator replay; do not add an outbox in this scope. The persisted summary may remain even though the request failed, so client retries can create another summary.

## Safe Testing and Deployment

- Do not create a new AWS environment. Run unit/e2e tests with Memory persistence and mocked SSM, SNS, SQS, Mongo, and Geoapify; do not send test messages to production SNS/SQS or create synthetic summaries in the production database.
- Before rollout, run tests, build, Terraform formatting/validation, and a reviewed Terraform plan. Keep plan artifacts out of Git and do not expose secret values in CI output.
- Deploy to the existing AWS environment in gated stages: read the currently deployed alias versions and pin those exact versions as required Terraform inputs; provision SSM parameters and IAM; apply additive infrastructure with summary publishing and the SQS event source mapping disabled; deploy candidate Lambda versions while keeping `live` aliases pinned; run read-only health/configuration checks and a worker validation-only invocation.
- Require explicit operator approval to promote candidate aliases and enable summary publishing/consumption. Then monitor naturally submitted summaries, Lambda errors, queue depth, and DLQ without logging contact/address values. No historical backfill is part of rollout.
- Roll back by disabling publishing and the event source mapping, restoring the prior `live` aliases, and retaining queued messages for diagnosis/replay; do not purge the queue automatically.

## Constitution Check (post-design)

| Gate | Status | Evidence |
|---|---|---|
| Preserve public API contracts | PASS | Existing summary response shape and center field names remain; no processing-status route is added. The no-backfill behavior is explicitly approved in the spec. |
| Respect layered architecture | PASS | The worker uses application services and repository contracts; AWS event delivery stays in infrastructure. |
| Verify behavior with focused tests | PASS | Quickstart defines isolated service/worker checks, build, Terraform validation, and candidate release checks. |
| Protect data and runtime boundaries | PASS | Events contain identifiers and version only; provider credentials are fetched from SSM at runtime and never stored in source or Terraform plaintext. |
| Keep changes small and failures explicit | PASS | No historical migration or status API; SQS failures use retries/DLQ, and publication failures are not swallowed. |

**Post-design gate result**: PASS. No constitution violations require an exception.

## Complexity Tracking

No constitution violations.
