# Data Model: Centros inativos

## Centro

Cadastro persistente com identidade `id` imutável. Estender a entidade de domínio existente:

| Campo | Tipo | Persistência | Regras |
|---|---|---|---|
| `id` | string | `_id` | Mantido durante inativação e reversão. |
| `status` | string opcional | `STATUS` | `PENDENTE` para centros sem classificação confirmada. Preserva valores já gravados e tolera a ausência do campo durante a transição. |

A primeira etapa preserva a visibilidade atual. Nas etapas seguintes, a consulta padrão mantém centros ativos, pendentes e legados sem status visíveis. O acesso histórico exige autorização e escopo. Transições cadastrais preservam os documentos e seus IDs.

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
| `proposedSituation` | Status informado na linha conciliada do Excel. |
| `appliedAt` / `result` | Idempotência e auditoria da aplicação. |
| `expectedCurrentSituation` | Condição compare-and-set para detectar concorrência. |

Correspondência ambígua/ausente não tem `centroId` aplicável. A reversão só restaura `previousSituation` se o valor atual ainda for igual ao valor aplicado.

## Regras de agregação

Todos os filtros de visibilidade e escopo precedem paginação, limites, totais, contagens distintas, ordenação de candidatos para `latest summary` e séries diárias. Antes da implementação, os relatórios devem adotar uma política documentada: centros elegíveis atualmente ou snapshots históricos de filiação. O modelo atual representa apenas a situação presente.
