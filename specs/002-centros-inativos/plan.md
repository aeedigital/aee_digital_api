# Plano de implementação — Centros inativos

**Funcionalidade** — 002-centros-inativos

**Especificação** — [spec.md](spec.md)

## Entrega atual

Persistir o status cadastral como `status` no domínio e `STATUS` no MongoDB. Atribuir `PENDENTE` aos centros existentes sem status e aos novos centros sem classificação confirmada. Preservar os valores preenchidos, a visibilidade dos centros e seus vínculos com summaries e respostas. Esta entrega atende RF-01, RF-06, RF-08 e CS-00 no escopo da inicialização.

## Desenho técnico

- **Domínio e persistência.** Estender a entidade de centro, o schema Mongo e o mapeamento do repositório. Usar o mesmo valor inicial no fluxo de criação dos dois drivers. A leitura deve tolerar documentos legados durante a transição.
- **Centros existentes.** Preparar uma atualização idempotente em MongoDB com condição de ausência de `STATUS` na própria escrita. Validar a execução e a reexecução em uma instância de teste. Quando houver registros legados carregados em Memory, inicializar apenas os que estiverem sem status.
- **Contrato HTTP.** Preservar os DTOs públicos, as respostas e a visibilidade nas consultas nesta etapa. Alterações cadastrais normais devem preservar o status armazenado.
- **Verificação.** Cobrir criação, leitura de legados, inicialização repetida, preservação de status preenchidos e compatibilidade HTTP. Rodar Jest focado e build.

## Verificação da constituição

| Princípio | Aplicação |
|---|---|
| Compatibilidade pública | Preservar formas das respostas, códigos e visibilidade atuais. |
| Arquitetura em camadas | Usar a entidade, o serviço e os repositórios existentes. |
| Testes focados | Verificar os dois drivers e o fluxo HTTP de centros. |
| Proteção de dados | Validar a inicialização em ambiente de teste e restringir a escrita a registros sem status. |
| Mudanças pequenas | Limitar a alteração cadastral ao campo de status e reutilizar os padrões locais. |

## Etapas posteriores

| Escopo | Pré-requisito |
|---|---|
| US1 e RF-02 — filtros operacionais e visibilidade de registros vinculados | Campo de status disponível. Incluir `PENDENTE` e legados sem status entre os registros visíveis e filtrar antes da paginação e das agregações. |
| US2 e RF-03 a RF-05 — histórico autorizado, cache e indicadores | Definir identidade, permissão e escopo antes de implementar `includeInactive`. Confirmar a política de população dos indicadores antes de alterar relatórios. |
| US3 e RF-07 — conciliação e atualização em lote | Receber o Excel, confirmar seus valores e conciliar as linhas com IDs persistidos. Prever simulação, aplicação condicional, auditoria e reversão. |

`research.md`, `data-model.md`, `quickstart.md` e `contracts/http-behavior.md` descrevem o desenho anterior da entrega completa. Revisar esses artefatos à luz da spec antes de executar as etapas posteriores.
