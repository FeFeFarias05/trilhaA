# trilhaA

API NestJS com Prisma e PostgreSQL.

## Passo a passo (rodar só a trilhaA)

A trilhaA funciona sozinha. A trilhaB, que traz o cockpit, depende dela: para ver a interface, siga o README da trilhaB (os dois repositórios lado a lado).

**Antes de começar:** Git, Docker com Compose v2 e `openssl`. A porta 3001 precisa estar livre. O repositório é privado.

```bash
git clone https://github.com/FeFeFarias05/trilhaA.git
cd trilhaA
cp .env.example .env
```

No `.env`, preencha os segredos sem exibi-los (o arquivo `.env` não vem no repositório):

```bash
sed -i.bak "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env
sed -i.bak "s/^APP_DB_PASSWORD=.*/APP_DB_PASSWORD=$(openssl rand -hex 16)/" .env && rm .env.bak
```

Para rodar os testes de integração no seu computador, troque também a senha em `DATABASE_URL` pelo mesmo valor de `APP_DB_PASSWORD`; para subir pelo Docker isso não é necessário. Escolha o modo da IA:

- `GEMINI_MODE=mock` (padrão): sem chave, usa um leitor de padrões no lugar do Gemini. Resultado repetível.
- `GEMINI_MODE=real` e `GEMINI_API_KEY=<sua chave>`: chama o Gemini (chave do Google AI Studio, só no `.env`). O plano gratuito pode usar o conteúdo para treino; o seed é fictício.

Suba e confira:

```bash
docker compose up --build
curl http://localhost:3001/health
```

Todas as rotas, exceto `/health`, exigem um token. Para gerar um de teste e listar as exceções do gestor:

```bash
curl -H "Authorization: Bearer $(npm run -s token:test -- MANAGER)" localhost:3001/exceptions
```

Detalhes dos papéis, rotas e do seed nas seções abaixo. Para testes automatizados: `npm test` (unitários) e `npm run test:int` (integração, precisa do banco no ar: `docker compose up -d db`).

## Configuração

```bash
cp .env.example .env
```

Com `GEMINI_MODE=mock` nenhuma chave da IA é necessária (`GEMINI_API_KEY` pode ficar vazia). É obrigatório trocar `JWT_SECRET` no `.env` por um segredo aleatório de 32 ou mais caracteres, o mesmo usado pelo BFF; sem isso a API não sobe:

```bash
openssl rand -hex 32
```

## Papéis do banco

As 5 tabelas de `origem` são somente leitura para a API por permissão do PostgreSQL, não por convenção.

- Administrador (`POSTGRES_USER`, via `DATABASE_URL_ADMIN`): dono das tabelas. Usado só por `prisma migrate deploy`, pelo provisionamento dos papéis e pelo seed, que insere na origem para simular o ERP.
- Aplicação (`trilha_app`, via `DATABASE_URL`): usado pela API em execução. Em `origem` tem só `USAGE` e `SELECT`; em `audit`, `SELECT`, `INSERT`, `UPDATE`, `DELETE` e uso das sequências, inclusive em tabelas criadas depois por migração (`ALTER DEFAULT PRIVILEGES`). Não tem `CREATE`, `TRUNCATE` nem posse de nenhum objeto; qualquer escrita na origem responde `permission denied`.

`APP_DB_PASSWORD` é obrigatória e precisa ter 16 ou mais caracteres (o valor do `.env.example` é inválido de propósito). Use hexadecimal para não precisar escapar a senha na URL, e repita o mesmo valor em `DATABASE_URL`:

```bash
openssl rand -hex 16
```

O provisionamento (`src/prisma/provision-roles.ts`, `npm run db:roles` depois de `npm run build`) é idempotente: cria `trilha_app` se não existir, sempre redefine a senha a partir de `APP_DB_PASSWORD` (trocar a variável e reiniciar aplica a nova senha) e reaplica as permissões. Ele usa o Prisma, já instalado em produção, em vez de um cliente `psql` ou do pacote `pg`: a senha entra como parâmetro ligado (`set_config`) e o comando `ALTER ROLE` é montado dentro do banco com `format('%L')`, então ela nunca aparece numa linha de comando, num log ou na saída.

## Autenticação

Todas as rotas, exceto `GET /health`, exigem `Authorization: Bearer <jwt>` assinado com `JWT_SECRET` em HS256 (outros algoritmos são rejeitados). Claims esperadas:

- `sub`: identificador do usuário (texto não vazio).
- `iss`: emissor, exatamente `trilha-bff` (obrigatório).
- `aud`: audiência, exatamente `trilha-a-api` (obrigatória).
- `iat`: emissão em segundos Unix (obrigatório). A idade máxima do token é de 2 horas contando do `iat`, mesmo que o `exp` seja maior.
- `exp`: expiração em segundos Unix (obrigatória).
- `role`: `AUDITOR` ou `MANAGER`.
- `region`: obrigatória e não vazia para `AUDITOR` (igual ao `regionCode` dos contratos, por exemplo `Sul`); ignorada para `MANAGER`.

O BFF precisa emitir `iss`, `aud` e `iat`; tokens antigos, sem esses claims, deixam de valer. O BFF da trilhaB já emite esses claims. `iat` mais de 60 segundos no futuro também responde 401. Token ausente, vencido, adulterado ou com claims inválidos responde 401; papel sem permissão responde 403.

- `AUDITOR` enxerga só a própria regional em `GET /exceptions` e `GET /pending-items`; enviar `regionCode` responde 400. Só ele usa `POST /audit/:contractCode`, e contrato de outra regional responde 404 (igual a contrato inexistente).
- `MANAGER` lê todas as regionais, com `regionCode` como filtro opcional, e recebe 403 em `POST /audit/:contractCode`.

Dados pessoais que a verificação de privacidade da memória de cálculo intencionalmente não sinaliza: números soltos de 8 a 10 dígitos sem DDD nem hífen (conflitam com identificadores internos) e telefones sem hífen, DDD ou prefixo `55`.

Gerar um token de teste válido por 2 horas, já com `iss`, `aud` e `iat` (lê `JWT_SECRET` do `.env`):

```bash
npm run token:test -- AUDITOR Sul
npm run token:test -- MANAGER
curl -H "Authorization: Bearer $(npm run -s token:test -- AUDITOR Sul)" localhost:3001/exceptions
```

## Executar com Docker

```bash
docker compose up --build
```

Verificação: http://localhost:3001/health

Ao subir, o container aplica as migrações, provisiona o papel `trilha_app` e roda o seed (`npm run seed`, só popula se a origem estiver vazia, e audita os contratos), os três com `DATABASE_URL_ADMIN`; depois inicia a API com `DATABASE_URL` (`trilha_app`), sem `DATABASE_URL_ADMIN`, `APP_DB_PASSWORD` e `POSTGRES_PASSWORD` no ambiente do processo.

## Contratos do seed

Datas de 2026, regionais Sul, Nordeste e Sudeste. Detalhes em `specs/001-regras-auditoria/seed.md`.

- C-001 (LIMP, Sul): contrato limpo, de controle; nenhuma exceção.
- C-002 (LIMP, Sul): reajuste de R$ 10 para R$ 11 desde 01/05; serviço de abril cobrado a R$ 11 gera E1.
- C-003 (LIMP, Nordeste): SLA 93% contra meta 98%; três E4 (a maior, a menor e por 1 centavo).
- C-004 (ELET, Sudeste): SLA 96% em categoria de meta 95%; nenhuma exceção.
- C-005 (LIMP, Sul): prorrogado sem verba até 30/06; serviço de julho gera E2.
- C-006 (VIGI, Nordeste): suspensão de 10/03 a 20/03 só em texto livre, sugerida pela IA; E2 só depois de aprovada.
- C-007 (LIMP, Sudeste): encerramento antecipado em 30/06; residual de 10/07 válido, serviço de 05/07 gera E2.
- C-008 (VIGI, Sul): corte em 30/06 e prazo residual de 60 dias; nota de 15/12 gera E8.
- C-009 (ELET, Sul): teto de R$ 120.000; nota A (fevereiro, emitida em abril) estoura o saldo e gera E3.
- C-010 (LIMP, Nordeste): fatura sem boletim gera E5; 120 m² faturados para 100 m² medidos gera E7.
- C-011 (ELET, Nordeste): estornos; documentos 5002 e 5003 geram E6, 5001 não.
- C-012 (LIMP, Sudeste): aditivo de R$ 20.000 evita o E3; texto jurídico sem informação útil não gera evento.
- C-013 (LIMP, Sul): serviço de 05/01 com preço da LPU só a partir de 01/02; sem exceção e uma pendência NO_PRICE_IN_FORCE.

Listar as exceções, ordenadas por gravidade (HIGH, MEDIUM, LOW). Cada item traz `regionCode`, a regional do contrato:

```bash
curl -H "Authorization: Bearer $TOKEN" localhost:3001/exceptions
```

Listar as pendências (movimentos sem preço vigente, gravados na auditoria e que não geram exceção), ordenadas por contrato e movimento; aceita os mesmos filtros `contractCode` e `regionCode`. Cada item traz `regionCode`, a regional do contrato:

```bash
curl -H "Authorization: Bearer $TOKEN" localhost:3001/pending-items
```

Reauditar um contrato:

```bash
curl -X POST -H "Authorization: Bearer $TOKEN" localhost:3001/audit/C-007
```

## Testes

```bash
npm test
```

Testes de integração (exigem o banco no ar, migrado e com `DATABASE_URL_ADMIN` apontando para `localhost:5432`). Eles conectam como administrador (`jest.int.setup.js` copia `DATABASE_URL_ADMIN` para `DATABASE_URL`); `src/prisma/roles.int-spec.ts` provisiona `trilha_app` com uma senha aleatória e prova as permissões conectado como ele:

```bash
docker compose up -d db
set -a; . ./.env; set +a
DATABASE_URL="$DATABASE_URL_ADMIN" npx prisma migrate deploy
npm run test:int
```

Atenção:

- `npm run test:int` apaga todas as tabelas do banco para o qual `DATABASE_URL_ADMIN` aponta, inclusive os dados de demonstração do seed. Use um banco separado ou reinicie a api para repopular.
- `npm run seed` roda `dist/seed/main`, então exige `npm run build` antes.
- Troque `POSTGRES_PASSWORD` e `APP_DB_PASSWORD` no `.env` antes de compartilhar a máquina ou a porta.
- A api escuta somente em localhost (`127.0.0.1:3001`).
- O `JWT_SECRET` do `.env` é lido só pelo processo; nunca o commite nem o registre em logs.

## Detectores por categoria

Os 8 detectores comuns (E1 a E8) rodam para todo contrato. Para uma categoria ter um detector extra, implemente `MovementDetector` (`type: 'MOVEMENT'`, recebe `MovementContext` e devolve uma exceção ou `null`) ou `ContractDetector` (`type: 'CONTRACT'`, recebe `ContractContext` e devolve uma lista) e registre-o em `DetectorRegistry`, injetável a partir do `ExceptionsModule`:

```ts
registry.register('LIMP', myDetector);
```

`AuditService.audit` executa os comuns primeiro e, depois, os extras da categoria do contrato. O código da exceção devolvida precisa ser um `ExceptionCode` existente (a gravidade vem de `SEVERITY_BY_CODE`).

## Decisão humana

Só o AUDITOR decide, e só exceções da própria regional. O MANAGER lê o histórico.

```http
POST /exceptions/:id/decisions
{ "action": "REJECT", "expectedStatus": "OPEN", "reason": "ADDENDUM_NOT_RECORDED", "comment": "aditivo 3 assinado em março" }
```

| `action` | De | Para | `reason` | `comment` |
|------|----|------|----------|--------------|
| `APPROVE` | `OPEN` | `APPROVED` | proibido | opcional, até 500 |
| `REJECT` | `OPEN` | `REJECTED` | obrigatório | obrigatório, 10 a 500 |
| `REOPEN` | `APPROVED` ou `REJECTED` | `OPEN` | proibido | obrigatório, 10 a 500 |

Motivos: `PRICE_NEGOTIATED_OUTSIDE_LPU`, `MEASUREMENT_CORRECTED_IN_FIELD`, `ADDENDUM_NOT_RECORDED`, `SOURCE_RECORD_ERROR`, `OTHER`.

`GET /exceptions/:id/decisions` devolve `{ id, regionCode, status, decisions }`, da decisão mais antiga para a mais nova. O histórico só cresce: o papel `trilha_app` não tem `UPDATE` nem `DELETE` em `exception_decision`. Uma exceção reaberta que deixa de ser detectada numa reauditoria não é apagada; fica com `obsolete: true` em `GET /exceptions`.

| Código | Quando |
|--------|--------|
| 201 | Decisão gravada; devolve `{ id, regionCode, status, decision }`. |
| 400 | Corpo inválido: ação, status ou motivo fora da lista; campo desconhecido; motivo faltando ao rejeitar ou enviado em outra ação; comentário fora do tamanho; id não numérico. |
| 401 | Sem token ou token inválido. |
| 403 | MANAGER tentando decidir. |
| 404 | Exceção inexistente ou de outra regional (a mesma resposta, para não revelar que existe). |
| 409 | `expectedStatus` diferente do status atual (alguém decidiu antes) ou ação que não vale para o status. Nada é gravado. |

## Workspace do alerta

`GET /exceptions/:id/workspace` (AUDITOR da regional e MANAGER) devolve, para um alerta:

- `exception`: os mesmos campos da listagem;
- `serviceDate`: data de execução do serviço (nula se a fatura não tem boletim);
- `timeline`: início e fim do contrato, todos os eventos (inclusive sugeridos pela IA), as versões de preço do item e `termAtServiceDate` (`effectiveEnd`, `cutoffDate`, `suspended`, `appliedEventIds` e `currentPrice`), calculados pelas mesmas funções da auditoria;
- `clause` (`type`, `text`, `fileName`) ou `noClauseReason` com o motivo.

| Código | Cláusula mostrada |
|--------|-------------------|
| E1 | Preço do aditivo que criou o preço vigente na competência |
| E2 | Suspensão, encerramento ou prazo, conforme o motivo da memória de cálculo |
| E3 | Teto |
| E4 | SLA |
| E8 | Encerramento |
| E5, E6, E7 | Nenhuma: regra operacional |

As cláusulas ficam na tabela `clause`, com o trecho literal do documento de contrato do GED. O seed cria um documento de contrato e as cláusulas de prazo, preço, SLA e teto para cada contrato; num ambiente real, elas viriam da extração por IA aprovada por um humano. Um banco semeado antes desta versão ganha as cláusulas ao subir de novo, mas os preços antigos não ganham `sourceAddendumNumber`: para ver a cláusula do aditivo de reajuste, recrie o volume (`docker compose down -v`).

## Extração de eventos com IA

Os documentos do GED e a observação jurídica do contrato (`ds_obs_juridica`) viram sugestões de eventos (suspensão, prorrogação, encerramento antecipado e aditivo de valor) que só passam a valer depois que um auditor aprova. A observação entra como documento `OBS-<cd_contrato>` (arquivo `ds_obs_juridica`) na camada de auditoria, sem alterar a origem; evento repetido entre a observação, o GED e as colunas estruturadas é descartado.

- **Fila.** A ingestão calcula o hash SHA-256 do texto de cada documento. Texto novo ou alterado vira `PENDING` em `document_extraction`; texto igual não é extraído de novo. Quando o texto muda, as sugestões daquele documento ainda pendentes viram `OBSOLETE`, saem da lista e da linha do tempo e ganham no histórico uma linha `MARK_OBSOLETE` do decisor "sistema"; aprovadas e rejeitadas não mudam. Um processador dentro da API pega um pendente por vez (a cada 10 s e ao subir), tenta até 3 vezes (espera 2 s e depois 4 s) e, se não conseguir, marca `FAILED`.
- **Modo.** `GEMINI_MODE=mock` usa um leitor de padrões de texto, sem chave. `GEMINI_MODE=real` chama o Gemini (`GEMINI_MODEL`, padrão `gemini-3.5-flash-lite`) com resposta em JSON de esquema fixo. CPF, CNPJ, e-mail, CEP e telefone do texto são mascarados antes do envio. Cada sugestão grava a origem (`mock: leitor de padrões` ou o modelo).
- **Conferências.** Toda resposta, real ou mock, passa por seis conferências antes de virar sugestão: formato do esquema; datas válidas e em ordem; trecho literal presente no documento; uma palavra do tipo no trecho (suspens…, prorrog…, encerr… ou rescis…, acrésc…); datas e valores escritos no próprio trecho; e não repetir um evento que o contrato já tem. A sugestão que falha é descartada e contada em `discards` do documento.
- **Ver a extração incremental.** Insira um termo em `origem.tb_anexos_ged` (por exemplo, com o texto "Ficam suspensos os serviços de 01/05/2026 a 05/05/2026.") e reinicie a `a-api`: a ingestão roda em toda subida, e a sugestão aparece em `GET /suggestions`.

| Rota | Quem | Efeito |
|------|------|--------|
| `GET /suggestions?state=PENDING\|DECIDED` | AUDITOR da regional, MANAGER | Sugestões esperando decisão (padrão) ou já aprovadas/rejeitadas, com trecho, arquivo e origem |
| `GET /suggestions/:id/decisions` | AUDITOR da regional, MANAGER | `{ id, regionCode, status, decisions }`: histórico de decisões, reaberturas e obsolescência |
| `GET /contracts/:contractCode/context` | AUDITOR da regional, MANAGER | Dados do contrato para o assistente de perguntas da trilhaB: fim efetivo, saldo, eventos aprovados, preços, cláusulas e exceções abertas, com limite por bloco e lista `truncated` |
| `POST /suggestions/:id/decision` | AUDITOR da regional | `{ action: APPROVE }` aprova e refaz a auditoria do contrato; `{ action: REJECT, reason, comment? }` rejeita; `{ action: REOPEN, comment }` (10 a 500 caracteres) volta para `SUGGESTED` e, se estava aprovada, refaz a auditoria |
| `GET /extraction/failures` | AUDITOR da regional, MANAGER | Documentos com `FAILED`, tentativas e código do erro |
| `POST /extraction/documents/:attachmentId/retry` | AUDITOR da regional | `FAILED` volta a `PENDING` |

| Situação | Resposta |
|----------|----------|
| Rejeitar sem motivo, ou aprovar com motivo | 400 |
| Ação que não vale para o status atual (decidir duas vezes, reabrir o que não foi decidido) | 409 |
| Reabrir sem justificativa de 10 a 500 caracteres | 400 |
| Sugestão ou documento de outra regional | 404 |
| MANAGER tentando decidir | 403 |
| Tentar de novo em documento que não falhou | 409 |

Motivos de rejeição: `WRONG_DATE`, `WRONG_TYPE`, `NOT_AN_EVENT`, `EXCERPT_DOES_NOT_SUPPORT`, `OTHER`. Cada decisão e reabertura vira uma linha em `suggestion_decision`, que a API só pode inserir; um trigger no banco impede mudar uma decisão já tomada por outro caminho que não seja reabrir. O log guarda só o id do documento e o código do erro, nunca o texto.

## Hooks do git

```bash
git config core.hooksPath .githooks
```
