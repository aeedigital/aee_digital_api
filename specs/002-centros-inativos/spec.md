# Especificação de funcionalidade — Centros inativos

**Funcionalidade**: 002-centros-inativos
**Criada em**: 07/12/2026
**Estado**: Rascunho para revisão

## Clarifications

### Session 2026-12-10

- Q: Como cadastrar o status dos centros antes do recebimento da planilha? → A: Persistir o campo `STATUS` com o valor temporário `PENDENTE` nos centros sem status. O solicitante enviará o Excel com o status de cada centro. A conciliação e a aplicação do lote ficam para a etapa seguinte.

## Cenários de uso e testes

Nesta etapa, a entrega é o campo persistido com o valor temporário. Os cenários de consulta descrevem o comportamento de visibilidade por status, e a aplicação do lote depende do recebimento e da conciliação do Excel.

### US1 — Consultar centros em operação (P1)

Como usuário da consulta operacional, quero ver apenas centros em operação para localizar casas disponíveis e consultar seus dados.

1. Dados centros ativos, pendentes ou legados sem status e centros desfiliados ou encerrados, quando consulto uma lista sem `includeInactive` ou com `includeInactive=false`, então aparecem apenas os centros ativos, pendentes e legados sem status, com seus dados vinculados.
2. Quando consulto diretamente o ID de um centro oculto ou o ID de um summary ou resposta desse centro, então recebo HTTP 404 na consulta padrão.
3. Quando filtro, ordeno ou pagino uma lista que contém centros ocultos na base, então as operações consideram apenas registros visíveis. Totais e contagens operacionais seguem a mesma regra.

### US2 — Consultar o histórico de um centro oculto (P1)

Como usuário autorizado a consultar o histórico, quero incluir centros ocultos na consulta para recuperar seus dados e registros anteriores sem reativá-los.

1. Dada a permissão de leitura do histórico, quando envio `includeInactive=true`, então listas incluem centros ativos e ocultos dentro do escopo autorizado, com todos os campos previstos no contrato da rota.
2. Com o mesmo parâmetro e permissão, a consulta direta ao centro, ao summary ou à resposta recupera o registro original. Os demais filtros e controles de escopo continuam aplicáveis.
3. Um pedido com `true` sem autenticação recebe 401. Um usuário autenticado sem a permissão recebe 403. Valores fora de `true` e `false` recebem 400, inclusive valores conflitantes repetidos.
4. Depois de uma consulta autorizada preencher o cache, uma consulta padrão continua omitindo inativos e uma consulta sem permissão continua sendo rejeitada.

### US3 — Aplicar e reverter o lote inicial (P2)

Como responsável pelo cadastro, quero conferir quais centros serão atualizados e poder reverter o lote sem afetar os vínculos históricos.

1. Após o recebimento do Excel, a simulação lê o status informado em cada linha. O cruzamento por nome ou apelido, cidade, UF e regional produz uma proposta por linha, com ID, status atual e status proposto quando houver correspondência única.
2. Casos ambíguos ou ausentes ficam pendentes de revisão. A aplicação atualiza somente a situação dos IDs reconciliados e registra o valor anterior. Uma nova execução reconhece mudanças já aplicadas e sinaliza alterações concorrentes.
3. Quando um centro é reativado ou tem sua situação restaurada, ele volta a aparecer na consulta padrão com o mesmo ID e com os mesmos summaries e respostas. A reversão detecta alterações posteriores no cadastro antes de restaurar o valor.

## Requisitos funcionais

- **RF-01.** Persistir o campo `STATUS` no cadastro de centros. Inicializar centros existentes sem status e novos centros sem classificação confirmada com `PENDENTE`, preservando status já preenchidos. A regra de visibilidade das consultas mantém visível o centro ativo, pendente ou legado sem status e oculta por padrão o centro desfiliado ou encerrado.
- **RF-02.** Aplicar a regra aos GETs de lista e detalhe de centros, summaries e respostas, aos subrecursos de centros e às consultas regionais de centros, summaries, visão da coordenação e centros com respostas.
- **RF-03.** Incluir os inativos com `includeInactive=true` nas rotas abrangidas. Manter os formatos existentes das respostas. Listas de summaries e respostas e buscas por seus IDs seguem a visibilidade do centro vinculado.
- **RF-04.** Validar a permissão e o escopo antes de obter ou servir resultados. Distinguir no cache a consulta padrão da consulta com inativos e invalidar as chaves afetadas ao mudar a situação.
- **RF-05.** Em `/regionais/overview` e `/summaries/stats`, usar a mesma população de centros em numeradores, denominadores e séries de eventos. Aplicar o filtro antes de paginação, limites, contagens e escolha do último summary. Confirmar necessidades de reprodução de indicadores históricos antes da implantação.
- **RF-06.** Preservar os IDs, os vínculos e os documentos de centros, summaries e respostas durante inativação e reversão.
- **RF-07.** Após o recebimento do Excel, permitir simular, aplicar e reverter o lote inicial com registro por ID. Substituir o valor temporário pelo status informado somente nos centros conciliados. Os demais centros conservam seu status.
- **RF-08.** Garantir o mesmo comportamento observável nos modos Mongo e Memory.

## Entidades

- **Centro.** Cadastro com identidade estável e status cadastral textual, persistido como `STATUS`. `PENDENTE` indica classificação ainda não confirmada.
- **Summary e resposta.** Registros vinculados ao centro pelo identificador armazenado.
- **Lote de atualização.** Proposta por linha da planilha com correspondência, situação anterior, situação pretendida e resultado da aplicação.

## Critérios de sucesso

- **CS-00.** Em Mongo e Memory, centros existentes sem status e novos centros sem classificação confirmada recebem `PENDENTE` e continuam visíveis. A inicialização preserva status já preenchidos.
- **CS-01.** Após aplicar o lote, todos os IDs inativados somem das consultas padrão e aparecem nas consultas autorizadas com o parâmetro, dentro do escopo da rota.
- **CS-02.** A contagem e os IDs dos summaries e respostas vinculados são iguais antes e depois da aplicação. Reativar um centro de teste restaura sua visibilidade com os mesmos vínculos.
- **CS-03.** A matriz de testes HTTP confirma filtros, paginação, contagens, códigos de erro e isolamento do cache em Mongo e Memory.
- **CS-04.** Reexecutar um lote já aplicado produz zero novas alterações. A reversão restaura a situação anterior dos registros elegíveis.

## Premissas e decisões pendentes

- O solicitante enviará o Excel com o status de cada centro. A quantidade de linhas, os valores informados e a correspondência com IDs persistidos serão confirmados com esse arquivo.
- A permissão e os perfis autorizados a usar `includeInactive=true` precisam ser definidos antes da implementação. A política proposta rejeita o acesso sem uma identidade verificável e a permissão correspondente.
- A especificação cobre consultas GET e a atualização cadastral controlada. Mudanças nas rotas de envio ou edição de formulários exigem definição de comportamento própria.
- A situação cadastral não representa automaticamente intervalos históricos de filiação. Se houver necessidade de reproduzir indicadores como eram em uma data passada, definir essa regra antes de mudar os relatórios envolvidos.
