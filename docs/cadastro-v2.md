# Cadastro anual v2: login com token e rotas `/v2`

Esta atualização acompanha a nova interface do cadastro anual (`aee_digital_front`, pasta `lib/v2`). Ela **só adiciona**: as coleções e rotas atuais continuam como estão; o que passa a exigir login fica atrás de `LEGACY_OPEN_ROUTES` durante a transição.

## O que entra
| Área | O que faz |
|---|---|
| `src/auth/` | `POST /auth/login` (hash bcrypt, JWT de 8 h, limite de 5 falhas em 15 min), guard global, política de acesso por perfil e escopo nas rotas antigas |
| `src/v2/` | Rotas novas `/v2/centros/:id/{revisao,rascunho/:etapa,entrega,atualizacao,analise,alteracoes,entregas}` e `/v2/dados` (base do painel) |
| `src/v2/publico.service.ts` | `GET /publico/centros`, **sem token**, no mesmo formato de `/centros?include=atendimento`. Serve o site "encontrar centro" (plugin `casas-espirita-mapa`, único outro consumidor da API). Usa nome, endereço e horários da última entrega do sistema novo e **não devolve horário** se a casa não autorizou a divulgação |
| `src/v2/legado/` | Lê os resumos do formulário antigo (`summaries`, `FORM_SNAPSHOT`) e os mostra no painel como entregas dos anos em que foram feitos. **Só leitura**: nada é gravado e o que o sistema novo já tem para o mesmo centro e ano prevalece |
| `src/v2/regras/vendor/` | As **mesmas** regras do protótipo (tópicos, validação, confirmação, entrega, atualização). Sincronize com `scripts/sincronizar-regras.sh` |
| `src/app.factory.ts`, `app.module.ts` | CORS por `CORS_ORIGINS`, validação estrita opcional, **sem** URI do MongoDB escrita no código |
| `scripts/migrar-senhas.mjs` | Troca as senhas em texto puro por hash (simulação por padrão) |
| `scripts/dev-memoria.ts` | API de exemplo em memória, para testar o front sem tocar no banco |

Coleções novas (as atuais não mudam): `v2_entregas` (índice único centro+ano), `v2_rascunhos`, `v2_alteracoes`.

## Variáveis de ambiente
| Variável | Obrigatória | Para quê |
|---|---|---|
| `MONGODB_URI` | sim | Não há mais valor padrão. Use uma senha **nova** (a antiga estava no Git) |
| `JWT_SECRET` | sim | 32+ caracteres aleatórios; guarde no Secrets Manager |
| `CORS_ORIGINS` | recomendado | Endereços do front separados por vírgula. Sem ela o CORS continua aberto |
| `LEGACY_OPEN_ROUTES` | transição | `true` = rotas antigas sem login, como hoje (o front antigo continua funcionando) |
| `HASH_ON_LOGIN` | na troca | `true` = senha antiga em texto puro é trocada por hash no 1º login |
| `STRICT_VALIDATION` | na troca | `true` = recusa campos desconhecidos nos corpos das requisições |
| `BCRYPT_COST` | não | Padrão 12 |

## Ordem de lançamento (produção)
**Antes de qualquer deploy** (senão a produção atual quebra):
1. **Trocar a senha do usuário do MongoDB Atlas** e liberar no Atlas só os IPs necessários. Hoje a produção sobe com a URI escrita no código; esta atualização **remove** esse valor padrão, então a Lambda precisa receber `MONGODB_URI` (a nova) e `JWT_SECRET`.
2. Criar `infra/secrets.auto.tfvars` (já ignorado pelo Git) com **o mapa inteiro**, porque ele substitui o de `terraform.tfvars`:
```hcl
lambda_env = {
  NODE_ENV           = "production"
  MONGODB_URI        = "mongodb+srv://USUARIO:SENHA_NOVA@SEU-CLUSTER.mongodb.net/test"   # o banco em uso se chama "test" (a URI atual não informa nome e cai nele); "aee_digital" está vazio
  JWT_SECRET         = "<openssl rand -hex 32>"
  CORS_ORIGINS       = "https://ENDERECO-DO-FRONT-NOVO"
  LEGACY_OPEN_ROUTES = "true"
}
```
3. Fazer backup de `passes` (e, de preferência, um snapshot do cluster).
4. Remover `.env.local` e `.env` do Git **e do histórico** (`git filter-repo`).

**Deploy (compatível: o front antigo continua funcionando)**
5. Aplicar o patch (`git apply`), `npm ci && npm test`, e rodar `scripts/deploy.sh` como de costume. O patch já inclui as rotas novas em `infra/main.tf` (`/auth/login`, `/v2/...`, `/publico/centros`); sem elas o API Gateway recusa as chamadas.
6. Conferir: `GET <api>/publico/centros` abre sem login; `GET <api>/centros` continua abrindo (LEGACY_OPEN_ROUTES); o front antigo carrega normalmente.
7. Se algo falhar: o `deploy.sh` guarda a versão anterior da Lambda; voltar o alias `live` para ela (`aws lambda update-alias --function-name aee-digital-api --name live --function-version <anterior>`).

**Front novo, sem tirar o antigo**
8. Publicar `entrega/frontend/` em **outro endereço** (outro bucket ou prefixo, ex. `/novo/`) com `config.js` apontando para a API, e testar com usuários reais (começar por um admin e um coordenador). Nada do front antigo muda.
9. **Site "encontrar centro":** no `wp-config.php`, `define('CE_API_URL', 'https://<api>/prod/publico/centros');`.
10. Quando o front novo estiver validado: apontar o endereço oficial para ele.

**Fechar (só depois, é o passo sem volta fácil)**
11. `LEGACY_OPEN_ROUTES=false`, `HASH_ON_LOGIN=true`, `STRICT_VALIDATION=true` na `lambda_env`; rodar `DRY_RUN=false node scripts/migrar-senhas.mjs`. **O front antigo para de funcionar aqui.**

**Atenção:** o painel (`/v2/dados`) lê todos os `summaries` antigos e devolve tudo numa resposta só. A Lambda tem limite de 6 MB de resposta e o API Gateway 29 s. Medir no passo 6; se estourar, aumentar `lambda_memory_mb`/`lambda_timeout_seconds` (até 28 s) e, se preciso, mover a agregação para o servidor.

## Segurança: situação de cada item da análise (`docs/integracao/01-analise-front-back-e-seguranca.md`)
| # | Item | Situação |
|---|---|---|
| 1 | Credenciais do Mongo no Git | URI padrão removida do código. **Falta (manual):** trocar a senha e limpar o histórico |
| 2 | API sem autenticação | Corrigido (guard global); aberto só enquanto `LEGACY_OPEN_ROUTES=true` |
| 3 | Senhas em texto puro | Hash no login e script em lote; ativa com `HASH_ON_LOGIN` |
| 4 | Login por GET com senha na URL | `POST /auth/login`. O endpoint antigo fecha no passo 5 |
| 5 | Autorização só no navegador | Corrigido: perfil e escopo conferidos no servidor (testes cobrem presidente, coordenador e `groups`) |
| 6 | Senha no `localStorage` | Corrigido no front novo (só o token, na aba) |
| 7 | CORS aberto | `CORS_ORIGINS` |
| 8 | `/clearcache` público | Só `admin`/`rootmaster` (com login) |
| 9 | Mass assignment | `groups` só por `admin`/`rootmaster`; coordenador regional só atribui `presidente`; `STRICT_VALIDATION` |
| 10 | Filtro LGPD só no navegador | Rota pública `/publico/centros` (sem dados de pessoas, respeita a autorização de divulgação). A consulta por respostas do front antigo (`/respostas`) não foi portada |
| 11 | Filtros do Mongoose vindos da query | **Pendente**: revisar `model.generic.service.ts` |
| 12 | Auditoria, throttling, `.env` do front no Git | Auditoria das alterações feita (`v2_alteracoes.porUsuarioId`). Throttling/WAF no API Gateway e `.env` do front: **pendentes** |
| 13 | API Gateway sem authorizer/WAF | **Pendente** (Terraform não foi alterado); o guard do Nest cobre a autorização |
| 14 | URI do Mongo com usuário e senha escritos em `app.module.ts` | Removida do código (ver item 1) |

## Fora desta entrega (precisa decisão)
- **Gestão de usuários e senhas** (as telas `/credenciais` e `/admin/usuarios` do front antigo, e a rota `/reset-password` que a API não tem). O front novo não tem essa tela. O front antigo quebra no passo 5; o ideal é construir `POST /auth/reset/:id` e a tela antes disso.
- **Anos anteriores**: o painel lê os `summaries` antigos pelo conversor (`src/v2/legado/converter.ts`). Resumos sem `FORM_SNAPSHOT` (anteriores ao instantâneo) são ignorados, não inventados. O mapeamento foi feito pelo formulário `Cadastro de Informações Anual` v5 (`docs/populated.json`) e testado com resumos fabricados; **falta conferir com uma cópia dos dados reais** (nomes das categorias e valores de Sim/Não).
- O conversor não preenche o nível de acessibilidade (o formulário antigo não perguntava) nem "Grupo de Pais" (não existia). Na tela da própria casa, o ano em andamento só aparece como entregue se foi entregue pelo front novo.
- Tabela `/relatorio` do front antigo (centro e situação): coberta pela planilha "Centros" e pelo quadro de pendências do painel novo.
- Agregação no servidor: `/v2/dados` entrega a base e o front calcula os quadros, como no protótipo. Se ficar pesado com muitos centros, mover o cálculo para o servidor.
- Hipótese a confirmar com o Bruno: o cadastro fica aberto de `START_DATE` até 31/12 do ano (pedido do teste com usuários: "aberto o ano todo").

## Sem homologação: como reduzir o risco
- Tudo que entra é aditivo: coleções novas (`v2_*`), rotas novas, e o conversor só lê. Nada altera `centros`, `summaries`, `answers` ou `passes`, exceto a migração de senhas, que só roda no passo 5.
- Teste local sem tocar no banco: `scripts/dev-memoria.ts`.
- Para testar com dados reais sem risco: restaurar um backup do Atlas em um cluster/banco temporário e apontar `MONGODB_URI` para ele (nunca para produção) antes do passo 2.
- Voltar atrás: `LEGACY_OPEN_ROUTES=true` reabre as rotas antigas; a migração de senhas é o único passo sem volta fácil (faça backup de `passes` antes).

## Limites conhecidos desta versão
- O limite de tentativas de login fica na memória de cada instância da Lambda; o limite global deve ir no API Gateway/WAF.
- A política das rotas antigas confere centro e regional pelo id na URL, no corpo e na query. Rotas que não estão na política são negadas para coordenador regional e presidente.
- Testado de ponta a ponta com a API em memória e o front em um navegador (login, 4 etapas, entrega, recarregar, painel do administrador e do coordenador). **Não** testado contra o MongoDB real nem em homologação.
