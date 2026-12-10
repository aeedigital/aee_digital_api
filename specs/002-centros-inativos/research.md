# Research: Centros inativos

## Persistência da situação cadastral

- **Decision**: Adicionar `situacaoCadastral` opcional ao domínio `Centro`, persistido em `SITUACAO_CADASTRAL`; valores normalizados `ATIVA`, `DESFILIADA`, `ENCERRADA`. Ausência e `ATIVA` são visíveis.
- **Rationale**: O repositório já converte campos UPPERCASE para camelCase e os documentos legados não podem desaparecer por falta do novo campo. Evitar reaproveitar `STATUS`, que já identifica estado de geocodificação em `LOCALIZACAO.STATUS`.
- **Alternatives considered**: Exclusão lógica genérica (`STATUS`) rejeitada por colisão semântica; exclusão física rejeitada por requisito de manter IDs e vínculos.

## Autorização e escopo para histórico

- **Decision**: Falhar fechado. Validar identidade, permissão dedicada e escopo autorizado antes de ler cache ou repositórios. O projeto atualmente não tem mecanismo geral de autenticação visível; integrar com mecanismo aprovado antes de ativar o parâmetro.
- **Rationale**: `includeInactive=true` expõe dados históricos e a spec exige 401/403 e manutenção do escopo.
- **Alternatives considered**: Chave secreta ad hoc ou credencial na query rejeitada por não fornecer modelo de identidade/escopo robusto; liberar sem autenticação contradiz RF-04.
- **Open decision**: Provedor de identidade, nome da permissão e mapeamento de perfis ainda precisam de decisão do produto/infra.

## Aplicação da visibilidade

- **Decision**: Preferir filtro de centro visível nos repositórios e propagar `includeInactive`/escopo como opção explícita. Consultas por ID de summary/answer devem verificar o centro pai; agregações devem restringir IDs antes de contagem, paginação ou escolha do summary mais recente.
- **Rationale**: O código atual separa centros, summaries e respostas; os repositórios Mongo e Memory precisam manter paridade. Filtrar depois do limite produz páginas incompletas e contagens erradas.
- **Alternatives considered**: Filtragem apenas no presenter rejeitada por exposição de detalhes, paginação incorreta e comportamento divergente em stats.

## Cache

- **Decision**: Incluir modo de visibilidade e escopo efetivo nas chaves das consultas afetadas; autorizar antes da leitura do cache e invalidar projeções correlatas ao atualizar situação.
- **Rationale**: Cache compartilhado não pode servir resposta histórica para requisição padrão ou requisição sem permissão.
- **Alternatives considered**: Uma chave única para ambos os modos rejeitada por risco de vazamento; desativar todo cache rejeitado como mudança ampla sem necessidade demonstrada.

## Indicadores regionais e estatísticos

- **Decision**: Fazer numeradores, denominadores e eventos usarem uma população consistente de centros elegíveis, filtrando antes de agregar. Confirmar se relatórios devem representar população atual ou snapshots históricos antes de alterar resultados.
- **Rationale**: `summaries.mongo.repository.ts` conta todos os centros atualmente e a versão Memory calcula centros respondentes; divergências podem surgir se o denominador for filtrado de modo diferente.
- **Alternatives considered**: Excluir inativos do total mas preservar seus eventos rejeitada por inconsistência; reconstruir intervalos históricos não é possível com um campo de situação atual apenas.
- **Open decision**: A decisão de reprodução histórica permanece pendente; não há histórico de afiliação suficiente identificado no modelo atual.

## Lote inicial e reversão

- **Decision**: Separar simulação read-only, aplicação condicionada ao valor atual e reversão condicionada ao estado aplicado. Registrar por ID o valor anterior (incluindo campo ausente), pretendido, hash/versão de origem, horário e resultado.
- **Rationale**: A spec requer idempotência, detecção de concorrência e reversão sem sobrescrever alterações posteriores.
- **Alternatives considered**: Atualização em massa incondicional rejeitada por sobrescrever mudanças concorrentes; guardar somente nomes rejeitado por identidade ambígua.
- **Open decision**: Correspondência dos cinco candidatos a IDs persistidos permanece pendente; exigir relatório de simulação revisado.
