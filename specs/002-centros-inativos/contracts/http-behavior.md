# HTTP behavior: centros inativos

## Listas e contagens operacionais

As respostas preservam os campos existentes. As rotas abaixo excluem centros encerrados e desfiliados por padrão e com `includeInactive=false`. `includeInactive=true` inclui esses centros sob as regras de acesso atuais da rota. Valores inválidos ou repetidos retornam HTTP 400.

- `GET /centros`
- `GET /regionais/overview`
- `GET /regionais/:id/centros`, `GET /regionais/:id/summaries`, `GET /regionais/:id/coord-summary` e `GET /regionais/:id/centros-with-answers`
- `GET /summaries/stats`

`PENDENTE` e ausência de status são visíveis. Nos indicadores a população filtrada é usada em totais, respostas e séries. O overview padrão calcula os resultados diretamente do Mongo para aplicar o filtro antes da agregação. A proteção de histórico e o filtro nas consultas diretas e demais rotas de registros vinculados pertencem ao escopo descrito a seguir.

## Regional de teste

As consultas GET ocultam por padrão a regional `670db855de561168547206da` e os centros vinculados ou com `STATUS=TESTE`, inclusive dos totais, projeções e consultas diretas. `includeTest=true` habilita esses registros de forma independente de `includeInactive`. O front envia a flag em telas internas para usuários com grupo `admin`. A flag de API é pública nesta entrega e controla a visibilidade sem autenticação adicional.

## Escopo posterior

## Query option

Rotas GET abrangidas aceitam `includeInactive=true|false` como query param opcional. Ausente equivale a `false`. Rejeitar valores inválidos, arrays/repetições conflitantes com HTTP 400. `true` requer identidade autenticada com permissão explícita e escopo autorizado. Sem identidade: 401. Identidade sem permissão: 403. Não consultar cache antes dessas verificações.

## Rotas abrangidas

- `GET /centros`, `GET /centros/:id`, `GET /centros/:id/summaries` e demais subrecursos GET existentes do centro.
- `GET /summaries`, `GET /summaries/:id`, `GET /summaries/stats`.
- `GET /answers`, `GET /answers/:id`.
- `GET /regionais/overview`, `GET /regionais/:id/centros`, `GET /regionais/:id/summaries`, `GET /regionais/:id/coord-summary` e `GET /regionais/:id/centros-with-answers`.

## Resultado de leitura

Sem `includeInactive=true`, apenas centros ativos, pendentes ou legados sem status são visíveis. Uma consulta direta a centro oculto, summary ou answer vinculado a centro oculto retorna 404 para não revelar a existência do vínculo. Com `true` autorizado, a rota aplica os mesmos filtros e limites de escopo existentes e inclui todos os estados. Listas, paginação e contagens filtram antes de ordenar, limitar ou agregar. O formato de cada resposta segue o contrato atual da rota.

## Cache e escrita

Modo de visibilidade e escopo efetivo diferenciam as chaves de cache. A autorização ocorre antes do cache. Alteração da situação invalida as projeções relacionadas a centros, summaries, answers e regionais. A atualização de situação não é um endpoint público novo nesta spec: aplicação/reversão do lote seguem procedimento controlado e compare-and-set conforme [data-model.md](../data-model.md).

## Indicadores

`/regionais/overview` e `/summaries/stats` precisam usar população coerente em totais e séries. A semântica de população atual versus reprodução histórica ainda requer decisão; não alterar esses resultados até a decisão ser registrada.
