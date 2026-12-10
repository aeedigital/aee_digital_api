# Data Model: Centros inativos

## Centro

Cadastro persistente com identidade `id` imutável. Estender a entidade de domínio existente:

| Campo | Tipo | Persistência | Regras |
|---|---|---|---|
| `id` | string | `_id` | Mantido durante inativação e reversão. |
| `situacaoCadastral` | enum opcional | `SITUACAO_CADASTRAL` | `ATIVA`, `DESFILIADA`, `ENCERRADA`; ausente em documentos legados equivale a visível. |

Visibilidade padrão: `situacaoCadastral` ausente ou `ATIVA`. Visibilidade histórica: todos os valores, somente após autorização e dentro do escopo. Transições cadastrais não apagam nem recriam documentos.

## Summary e Answer

Entidades existentes, vinculadas por `centroId`. Nenhum campo ou vínculo muda. Em GET padrão, resultado só é legível se o centro vinculado for visível. Com acesso histórico autorizado, o vínculo pode ser consultado sem reativar o centro. Registros sem centro correspondente continuam sujeitos às regras atuais e não devem ser expostos como vinculados a centro inativo.

## Lote de situação cadastral

Registro de auditoria por linha/candidato, em armazenamento de controle ou artefato versionado aprovado antes da aplicação:

| Campo | Propósito |
|---|---|
| `sourceRow` | Referência à linha da planilha de origem. |
| `matchCandidates` | IDs candidatos e atributos usados no cruzamento. |
| `centroId` | ID somente quando a correspondência é única. |
| `previousSituation` | Valor anterior; precisa distinguir campo ausente de valor explícito. |
| `proposedSituation` | `DESFILIADA` ou `ENCERRADA` da linha conciliada. |
| `appliedAt` / `result` | Idempotência e auditoria da aplicação. |
| `expectedCurrentSituation` | Condição compare-and-set para detectar concorrência. |

Correspondência ambígua/ausente não tem `centroId` aplicável. A reversão só restaura `previousSituation` se o valor atual ainda for igual ao valor aplicado.

## Regras de agregação

Todos os filtros de visibilidade e escopo precedem paginação, limites, totais, contagens distintas, ordenação de candidatos para `latest summary` e séries diárias. Antes da implementação, os relatórios devem adotar uma política documentada: centros elegíveis atualmente ou snapshots históricos de filiação. O modelo atual representa apenas a situação presente.
