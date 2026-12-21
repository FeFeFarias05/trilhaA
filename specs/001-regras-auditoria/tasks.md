# Regras de auditoria — Tarefas

Plano: `specs/001-regras-auditoria/plan.md`. Spec: `specs/001-regras-auditoria/spec.md`. Seed: `specs/001-regras-auditoria/seed.md`.

Testes unitários: `npm test`. Testes de integração: `npm run test:int` com o banco do compose no ar (`docker compose up -d db`) e `DATABASE_URL=postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@localhost:5432/<POSTGRES_DB>`.

## Task 1: Modelo de dados e migração

**Files:**
- Modify: `prisma/schema.prisma`, `package.json`, `docker-compose.yml`, `README.md`
- Create: `prisma/migrations/*_modelo_inicial/`, `jest.int.json`, `src/prisma/schema.int-spec.ts`

**Interfaces:**
- Produces: modelos Prisma de `plan.md` (seção Modelo de dados) com `@@schema("auditoria")`, e as 5 tabelas de origem com `@@schema("origem")`: `TbContratosMestre`, `TbItensLpuOrigem`, `TbMedicoesCampo`, `TbFaturasSap`, `TbAnexosGed` (`@@map` para os nomes `tb_*`, colunas com `@map` para os nomes do desafio, datas como `String`, valores como `Decimal`). Enums Prisma: `TipoEvento`, `OrigemEvento`, `StatusEvento`, `TipoMovimento`, `CodigoExcecao`, `Gravidade`, `Sentido`, `StatusExcecao`, `DecisaoAuditor`.
- Produces: script `test:int` (`jest --config jest.int.json --runInBand`), `jest.int.json` com `testRegex` `.*\.int-spec\.ts$` e `rootDir` `src`.

- [x] **Step 1: Escrever `schema.int-spec.ts`.** Consulta `information_schema.tables` e afirma que `origem` tem exatamente as 5 tabelas `tb_*` e `auditoria` tem as 11 tabelas do plano.
- [x] **Step 2: Ver falhar.** `npm run test:int` falha por tabelas ausentes.
- [x] **Step 3: Implementar.** Habilitar `multiSchema` no `generator`, `schemas = ["origem", "auditoria"]` no `datasource`, escrever os modelos, gerar a migração com `npx prisma migrate dev --name modelo_inicial`. No `docker-compose.yml`, publicar o serviço `db` apenas em `127.0.0.1:5432:5432`. Documentar `test:int` no `README.md`.
- [x] **Step 4: Verificar.** `npx prisma validate` e `npm run test:int` passam; `docker compose up --build` continua saudável.
- [x] **Step 5: Commit** `feat: add audit data model and source tables`.

## Task 2: Funções puras de domínio

**Files:**
- Create: `src/dominio/data-origem.ts`, `src/dominio/dinheiro.ts`, `src/dominio/regras-categoria.ts` e os `.spec.ts` ao lado

**Interfaces:**
- Produces: `parseDataOrigem(texto: string): Date` (meia-noite UTC; lança `DataOrigemInvalidaError` com o texto recebido), `arredondarCentavos(valor: Prisma.Decimal): Prisma.Decimal` (2 casas, `ROUND_HALF_UP`), `interface RegrasCategoria { slaMetaPct: Prisma.Decimal; prazoResidualDias: number; valorDevido(base: Prisma.Decimal, slaPct: Prisma.Decimal): { exato: Prisma.Decimal; arredondado: Prisma.Decimal } }`, `resolverRegras(config: { slaMetaPct: Prisma.Decimal; regraDescontoSla: string; regraArredondamento: string; prazoResidualDias: number }): RegrasCategoria` (mapas de estratégias por nome; nome desconhecido lança erro com o nome).

- [x] **Step 1: Escrever os testes.**
  - `parseDataOrigem('10/03/2026')` é 2026-03-10; `'31/02/2026'`, `'2026-03-10'` e `''` lançam `DataOrigemInvalidaError`.
  - `arredondarCentavos`: `9489.795918` vira `9489.80`; `2.005` vira `2.01`; `2.004` vira `2.00`.
  - `valorDevido(10000, 93)` com meta 98: `arredondado` é `9489.80` e `exato` começa com `9489.7959`; com SLA 98 e com SLA 100, `arredondado` é `10000.00` (fator nunca passa de 1).
  - `resolverRegras` com `regraDescontoSla: 'FAIXAS'` lança erro citando `FAIXAS`; com `PROPORCIONAL` e `MEIO_PARA_CIMA` resolve.
- [x] **Step 2: Ver falhar.** `npm test`.
- [x] **Step 3: Implementar** as quatro assinaturas. Desconto `PROPORCIONAL`: `base × min(1, sla ÷ meta)`. Arredondamento `MEIO_PARA_CIMA` usa `arredondarCentavos`.
- [x] **Step 4: Verificar.** `npm test` passa.
- [x] **Step 5: Commit** `feat: add domain money, date and category rules`.

## Task 3: Ingestão da origem

**Files:**
- Create: `src/ingestao/ingestao.service.ts`, `src/ingestao/ingestao.module.ts`, `src/ingestao/ingestao.service.int-spec.ts`
- Modify: `src/app.module.ts`

**Interfaces:**
- Consumes: modelos da Task 1, `parseDataOrigem` da Task 2.
- Produces: `IngestaoService.ingerir(): Promise<void>`, idempotente.

- [x] **Step 1: Escrever os testes de integração.** Cada teste limpa as tabelas e insere linhas em `origem`.
  - Contrato com `vl_aditivo_1` 20000, `vl_aditivo_2` nulo ou zero e `dt_prorrogacao_fim` preenchida: gera `Contrato` com datas `Date`, um `EventoContratual` `ADITIVO_FINANCEIRO` de 20000 e um `PRORROGACAO` com `dtFim`, ambos `ESTRUTURADA` e `APROVADO`.
  - Categoria inexistente em `categoria`: criada com meta 98, `PROPORCIONAL`, `MEIO_PARA_CIMA`, 90 dias; categoria já existente não é alterada.
  - Preços do mesmo item com início 01/01 (fim nulo) e 01/05: o primeiro fica com `dtFimVigencia` 30/04 e o último com fim nulo; um preço com fim original preenchido mantém o fim.
  - Estorno em origem positivo chega a `MovimentoFatura` positivo com `tpMovimento` `ESTORNO`.
  - Data inválida em `dt_inicio_orig` faz `ingerir()` lançar erro que cita `cd_contrato`.
  - Chamar `ingerir()` duas vezes não duplica nenhuma linha.
- [x] **Step 2: Ver falhar.** `npm run test:int`.
- [x] **Step 3: Implementar `ingerir()`** em uma transação. Eventos `ESTRUTURADA` do contrato são apagados e recriados; eventos de origem `IA` nunca são tocados. Os demais registros são gravados por chave natural.
- [x] **Step 4: Verificar.** `npm run test:int` passa.
- [x] **Step 5: Commit** `feat: ingest source tables into audit model`.

## Task 4: Preço vigente e vigência do contrato

**Files:**
- Create: `src/vigencia/preco.ts`, `src/vigencia/vigencia.ts` e os `.spec.ts` ao lado

**Interfaces:**
- Produces: `precoVigente<T extends { cdItemServico: string; dtInicioVigencia: Date; dtFimVigencia: Date | null }>(precos: T[], cdItemServico: string, dataExecucao: Date): T | null`; `interface EventoVigencia { tipo: 'ADITIVO_FINANCEIRO' | 'PRORROGACAO' | 'SUSPENSAO' | 'ENCERRAMENTO_ANTECIPADO'; status: 'SUGERIDO' | 'APROVADO' | 'REJEITADO'; dtInicio: Date | null; dtFim: Date | null }`; `dataCorte(eventos: EventoVigencia[]): Date | null` (o `dtFim` do encerramento aprovado); `avaliarVigencia(janela: { dtInicio: Date; dtFimOriginal: Date; eventos: EventoVigencia[] }, dataExecucao: Date): { vigente: true } | { vigente: false; motivo: 'ANTES_DO_INICIO' | 'APOS_FIM' | 'SUSPENSO' | 'APOS_CORTE' }`.

- [x] **Step 1: Escrever os testes.**
  - Preço R$ 10 (01/01 a 30/04) e R$ 11 (desde 01/05): execução 15/04 resolve R$ 10; 01/05 resolve R$ 11; 31/12 resolve R$ 11 (fim nulo); execução anterior a 01/01 devolve `null`.
  - Fim 31/03, prorrogação aprovada até 30/06: 15/05 é vigente; 02/07 é `APOS_FIM`.
  - Suspensão aprovada 10/03 a 20/03: 10/03 e 20/03 são `SUSPENSO`; 09/03 e 21/03 são vigentes.
  - Suspensão com status `SUGERIDO` ou `REJEITADO` é ignorada.
  - Corte aprovado em 30/06: 30/06 é vigente; 01/07 é `APOS_CORTE`.
  - `dataCorte` devolve `null` sem encerramento aprovado.
- [x] **Step 2: Ver falhar.** `npm test`.
- [x] **Step 3: Implementar** as três funções. Fim efetivo é o maior entre `dtFimOriginal` e o `dtFim` da prorrogação aprovada. Em sobreposição de preços, vale o de maior `dtInicioVigencia`.
- [x] **Step 4: Verificar.** `npm test` passa.
- [x] **Step 5: Commit** `feat: add price lookup and contract validity rules`.

## Task 5: Consolidação de saldo com trava

**Files:**
- Create: `src/saldo/lancamentos.ts`, `src/saldo/lancamentos.spec.ts`, `src/saldo/saldo.service.ts`, `src/saldo/saldo.module.ts`, `src/saldo/saldo.service.int-spec.ts`

**Interfaces:**
- Consumes: modelos da Task 1.
- Produces: `interface MovimentoSaldo { id: number; tpMovimento: 'FATURA' | 'ESTORNO'; dtEmissaoNf: Date; vlTotalMovimento: Prisma.Decimal }`; `interface LancamentoCalculado { idMovimento: number; valorAssinado: Prisma.Decimal; saldoApos: Prisma.Decimal; ordem: number }`; `calcularLancamentos(movimentos: MovimentoSaldo[]): LancamentoCalculado[]` (ordem por `dtEmissaoNf`, depois `id`; estorno entra negativo; `ordem` começa em 1); `SaldoService.consolidar(cdContrato: string): Promise<{ tetoTotal: Prisma.Decimal; consumido: Prisma.Decimal; lancamentos: LancamentoCalculado[] }>`.

- [x] **Step 1: Escrever os testes.**
  - Unitário: nota A (emissão em abril, 70000) e nota B (emissão em março, 60000) resultam em B com `saldoApos` 60000 e `ordem` 1, A com 130000 e `ordem` 2; um estorno de 3000 entra com `valorAssinado` -3000 e reduz o saldo.
  - Integração: `consolidar` grava `LancamentoCalculado` em `LancamentoSaldo`, `consumido` e `tetoTotal` (teto inicial mais aditivos aprovados, ignorando `SUGERIDO`) em `SaldoContrato`, e sobe `versao`.
  - Integração: 20 chamadas simultâneas de `consolidar` para o mesmo contrato terminam sem erro, com um lançamento por movimento e `consumido` igual à soma esperada.
  - Integração: inserir uma fatura atrasada com emissão anterior e chamar `consolidar` de novo reordena os lançamentos e atualiza os `saldoApos`.
- [x] **Step 2: Ver falhar.** `npm test` e `npm run test:int`.
- [x] **Step 3: Implementar.** `consolidar` abre uma transação, garante a linha de `SaldoContrato` (insert ignorando conflito), trava com `SELECT ... FOR UPDATE` via `$queryRaw`, lê os movimentos, aplica `calcularLancamentos`, substitui os lançamentos do contrato e atualiza saldo e versão.
- [x] **Step 4: Verificar.** Os dois comandos passam.
- [x] **Step 5: Commit** `feat: add balance consolidation with row lock`.

## Task 6: Detectores E1, E4, E5 e E7

**Files:**
- Create: `src/excecoes/tipos.ts`, `src/excecoes/gravidade.ts`, `src/excecoes/detectores/item.ts`, `src/excecoes/detectores/item.spec.ts`

**Interfaces:**
- Consumes: `RegrasCategoria` (Task 2).
- Produces em `tipos.ts`: `type CodigoExcecao = 'E1' | 'E2' | 'E3' | 'E4' | 'E5' | 'E6' | 'E7' | 'E8'`; `type Gravidade = 'ALTA' | 'MEDIA' | 'BAIXA'`; `type Sentido = 'A_MAIOR' | 'A_MENOR'`; `interface MemoriaCalculo { regra: string; entradas: Record<string, string>; passos: string[]; resultado: string }`; `interface ExcecaoDetectada { codigo: CodigoExcecao; gravidade: Gravidade; idMovimento: number; sentido: Sentido | null; valorCobrado: Prisma.Decimal | null; valorDevido: Prisma.Decimal | null; diferenca: Prisma.Decimal | null; memoria: MemoriaCalculo }`; `interface MovimentoFaturaDado { id: number; nrDocMiro: string; cdContrato: string; idBoletimRef: string | null; tpMovimento: 'FATURA' | 'ESTORNO'; dtEmissaoNf: Date; qtdFaturada: Prisma.Decimal; vlUnitarioCobrado: Prisma.Decimal; vlTotalMovimento: Prisma.Decimal }`; `interface MedicaoDado { idBoletim: string; cdItemServico: string; dtExecucaoServico: Date; qtdMedida: Prisma.Decimal; pctSlaAtingido: Prisma.Decimal }`; `interface ContextoMovimento { movimento: MovimentoFaturaDado; boletim: MedicaoDado | null; precoVigente: Prisma.Decimal | null; regras: RegrasCategoria }`.
- Produces em `gravidade.ts`: `GRAVIDADE_POR_CODIGO: Record<CodigoExcecao, Gravidade>` conforme o plano.
- Produces em `item.ts`: `detectarPrecoDivergente`, `detectarSlaAbaixoMeta`, `detectarQuantidadeAcimaMedido`, `detectarFaturaSemBoletim`, cada uma `(ctx: ContextoMovimento) => ExcecaoDetectada | null`.

- [x] **Step 1: Escrever os testes.** Todos só para `FATURA`; um `ESTORNO` devolve `null` em todas.
  - E1: LPU 100, cobrado 101: exceção `A_MAIOR`, `diferenca` 1; cobrado 100: `null`; cobrado 99: `A_MENOR`; `precoVigente` nulo: `null`.
  - E4: 100 m² medidos, preço 100, SLA 93, meta 98: total 10000 dá `A_MAIOR` com `valorDevido` 9489.80 e `diferenca` 510.20; total 9000 dá `A_MENOR` com 489.80; total 9489.81 dá `A_MAIOR` com 0.01; total 9489.80 dá `null`; SLA 98 dá `null`; SLA 100 dá `null`. A `memoria.entradas` traz o valor exato e o arredondado.
  - E7: `qtdFaturada` 120 e `qtdMedida` 100 dá E7 com gravidade `ALTA`; 100 e 100 dá `null`.
  - E5: `boletim` nulo dá E5 com gravidade `BAIXA`; com boletim dá `null`.
  - Sem boletim, E1, E4 e E7 devolvem `null`.
  - `GRAVIDADE_POR_CODIGO` bate com a tabela do plano.
- [x] **Step 2: Ver falhar.** `npm test`.
- [x] **Step 3: Implementar** tipos, mapa e os quatro detectores. `memoria` descreve regra, entradas e passos em português.
- [x] **Step 4: Verificar.** `npm test` passa.
- [x] **Step 5: Commit** `feat: add price, sla, quantity and missing report detectors`.

## Task 7: Detectores E2 e E8

**Files:**
- Create: `src/excecoes/detectores/vigencia.ts`, `src/excecoes/detectores/vigencia.spec.ts`

**Interfaces:**
- Consumes: `avaliarVigencia`, `dataCorte` (Task 4), tipos (Task 6).
- Produces: `detectarForaVigencia(ctx: { movimento: MovimentoFaturaDado; boletim: MedicaoDado | null; janela: Parameters<typeof avaliarVigencia>[0] }): ExcecaoDetectada | null` e `detectarResidualForaDoPrazo(ctx: { movimento: MovimentoFaturaDado; boletim: MedicaoDado | null; corte: Date | null; prazoResidualDias: number }): ExcecaoDetectada | null`.

- [x] **Step 1: Escrever os testes.**
  - E2: execução após a prorrogação gera E2 `ALTA` com o motivo `APOS_FIM` na memória; execução dentro da suspensão aprovada gera E2; execução vigente, ou movimento sem boletim, dá `null`.
  - E8 com corte 30/06 e prazo 60: execução 20/06 e emissão 29/08 dá `null`; emissão 30/08 dá E8 `MEDIA`; com prazo 90, emissão 10/07 dá `null` e emissão 15/12 dá E8.
  - E8 não dispara quando a execução é posterior ao corte (esse caso é E2) nem quando `corte` é nulo.
- [x] **Step 2: Ver falhar.** `npm test`.
- [x] **Step 3: Implementar** os dois detectores. Soma de dias corridos sobre datas UTC.
- [x] **Step 4: Verificar.** `npm test` passa.
- [x] **Step 5: Commit** `feat: add validity and residual deadline detectors`.

## Task 8: Detectores E3 e E6

**Files:**
- Create: `src/excecoes/detectores/saldo.ts`, `src/excecoes/detectores/saldo.spec.ts`

**Interfaces:**
- Consumes: `LancamentoCalculado` (Task 5), tipos (Task 6).
- Produces: `detectarEstouroSaldo(tetoTotal: Prisma.Decimal, movimentos: MovimentoFaturaDado[], lancamentos: LancamentoCalculado[]): ExcecaoDetectada[]` (para cada FATURA cujo `saldoApos` passa o teto: E3 `ALTA`, `A_MAIOR`, `diferenca` igual ao excesso) e `detectarEstornoInconsistente(movimentos: MovimentoFaturaDado[]): ExcecaoDetectada[]`.

- [x] **Step 1: Escrever os testes.**
  - E3: teto 120000, lançamentos B (60000, saldo 60000) e A (70000, saldo 130000): uma exceção na nota A com `diferenca` 10000 e nenhuma na B; saldo exatamente igual ao teto não gera exceção; um estorno nunca gera E3.
  - E6: documento 5001 com fatura 10000 e estorno 3000 dá `[]`; documento 5002 só com estorno 500 dá E6 no estorno; documento 5003 com fatura 1000 e estorno 1500 dá E6 no estorno; faturas de outro contrato com o mesmo `nrDocMiro` não cobrem o estorno.
- [x] **Step 2: Ver falhar.** `npm test`.
- [x] **Step 3: Implementar** os dois detectores.
- [x] **Step 4: Verificar.** `npm test` passa.
- [x] **Step 5: Commit** `feat: add balance overrun and reversal detectors`.

## Task 9: Auditoria e API de exceções

**Files:**
- Create: `src/excecoes/auditoria.service.ts`, `src/excecoes/auditoria.service.int-spec.ts`, `src/excecoes/excecoes.controller.ts`, `src/excecoes/excecoes.controller.spec.ts`, `src/excecoes/excecoes.module.ts`, `src/excecoes/dto/listar-excecoes.dto.ts`
- Modify: `src/app.module.ts`

**Interfaces:**
- Consumes: `IngestaoService` (Task 3), `SaldoService` (Task 5), funções das Tasks 2, 4, 6, 7 e 8.
- Produces: `AuditoriaService.auditar(cdContrato: string): Promise<{ excecoes: ExcecaoDetectada[]; pendencias: { idMovimento: number; motivo: 'SEM_PRECO_VIGENTE' }[] }>` (lança `NotFoundException` para contrato desconhecido); rotas `POST /auditoria/:cdContrato` (200 com o resultado) e `GET /excecoes?cdContrato=&cdRegional=` (lista ordenada `ALTA`, `MEDIA`, `BAIXA`, depois `idMovimento`; dinheiro como string decimal).

- [x] **Step 1: Escrever os testes.**
  - Integração: contrato com um estouro e um preço divergente grava as exceções com gravidade; reauditar duas vezes não duplica; uma exceção já `APROVADA` é preservada; uma exceção `ABERTA` que deixou de valer é removida; movimento com boletim e sem preço vigente aparece em `pendencias` e não em `excecoes`.
  - Controller (unitário, serviços mockados): contrato desconhecido responde 404; `GET /excecoes` repassa os filtros; query com parâmetro desconhecido responde 400 (ValidationPipe com `forbidNonWhitelisted`).
- [x] **Step 2: Ver falhar.**
- [x] **Step 3: Implementar.** `auditar` carrega contrato, categoria (`resolverRegras`), eventos `APROVADO`, preços, boletins e movimentos; chama `consolidar`; monta os contextos; roda todos os detectores; grava em uma transação, com upsert pela chave (`idMovimento`, `codigo`).
- [x] **Step 4: Verificar.** `npm test` e `npm run test:int` passam.
- [x] **Step 5: Commit** `feat: add audit service and exceptions api`.

## Task 10: Seed dos 12 contratos e aceitação

**Files:**
- Create: `src/seed/dados.ts` (ou uma pasta `src/seed/dados/`), `src/seed/main.ts`, `src/seed/acceptance.int-spec.ts`
- Modify: `package.json` (script `seed`: `node dist/seed/main`), `Dockerfile` (CMD), `README.md`

**Interfaces:**
- Consumes: tudo das Tasks 1 a 9.
- Produces: `executarSeed(): Promise<void>` (idempotente: se `tb_contratos_mestre` já tem linhas, não faz nada), usado por `main.ts`.

- [x] **Step 1: Escrever `acceptance.int-spec.ts`.** Executa o seed contra o banco limpo e afirma, por contrato, o conjunto exato de exceções (código e movimento) conforme `seed.md`, sem exceções extras:
  - C-001 e C-004: nenhuma. C-002: uma E1, no serviço de abril. C-005: uma E2, no serviço de julho.
  - C-003: três E4 (cobrado 10000 `A_MAIOR`, 9000 `A_MENOR`, 9489.81 `A_MAIOR` com diferença 0.01).
  - C-006: nenhuma enquanto a suspensão está `SUGERIDO`; depois de atualizar o evento para `APROVADO` e chamar `auditar`, uma E2.
  - C-007: uma E2 (serviço de 05/07); a nota residual de 10/07 não gera exceção. C-008: uma E8 (emissão 15/12).
  - C-009: uma E3, na nota A, e `consumido` final de 130000. C-010: uma E5 e uma E7, em movimentos distintos.
  - C-011: E6 nos documentos 5002 e 5003 e nenhuma no 5001. C-012: nenhuma exceção, `tetoTotal` 140000 (por exemplo, teto inicial 120000 mais o aditivo aprovado de 20000) e zero eventos `IA` para o contrato.
  - Rodar o seed duas vezes não duplica nada.
- [x] **Step 2: Ver falhar.**
- [x] **Step 3: Implementar o seed.** Cria categorias LIMP, ELET (meta 95) e VIGI (prazo 60), os 12 contratos nas tabelas de origem com as datas `DD/MM/YYYY`, os eventos de IA de C-006 (`SUGERIDO`, com trecho literal) e C-007 (corte, `APROVADO`, `aprovadoPor` `seed`), os textos jurídicos e os anexos; chama `ingerir()` e `auditar` para todos os contratos. As 3 regionais (Sul, Nordeste, Sudeste) são as de `seed.md`. Alterar o CMD do `Dockerfile` para `["sh", "-c", "npx prisma migrate deploy && node dist/seed/main && node dist/main"]`. Descrever no `README.md` os 12 contratos e como consultar `GET /excecoes`.
- [x] **Step 4: Verificar.** `npm test` e `npm run test:int` passam. A partir de um clone limpo, `cp .env.example .env && docker compose up --build`: a API fica saudável, `GET /excecoes` responde com a lista ordenada por gravidade e `docker compose down -v` limpa tudo. Anexar a saída bruta ao relatório.
- [x] **Step 5: Commit** `feat: add seed with twelve audit contracts`.

## Task 11: Pendências persistidas e listadas

**Files:**
- Modify: `prisma/schema.prisma`, `src/excecoes/auditoria.service.ts`, `src/excecoes/excecoes.controller.ts`, `src/seed/dados.ts`, `src/seed/acceptance.int-spec.ts`, `README.md`, `specs/001-regras-auditoria/seed.md` (já atualizado)
- Create: `prisma/migrations/*_pendencia/`, `src/excecoes/dto/listar-pendencias.dto.ts` (ou reuso do DTO de listagem de exceções), testes ao lado do código

**Interfaces:**
- Consumes: `AuditoriaService.auditar` (as pendências já saem em `resultado.pendencias`), DTOs de validação com `PADRAO_CODIGO`.
- Produces: modelo `Pendencia` (`id`, `cdContrato`, `idMovimento`, `motivo` enum `MotivoPendencia { SEM_PRECO_VIGENTE }`, único em `idMovimento` + `motivo`, `@@schema("auditoria")`); `AuditoriaService.listarPendencias(filtro: { cdContrato?: string; cdRegional?: string })`; rota `GET /pendencias?cdContrato=&cdRegional=` devolvendo itens `{ id, cdContrato, idMovimento, nrDocMiro, linha, idBoletimRef, motivo }`, ordenados por `cdContrato`, `idMovimento`, com `take: 500`.

- [x] **Step 1: Escrever os testes.**
  - Integração: movimento com boletim e sem preço vigente grava uma `Pendencia` e nenhuma exceção E1 ou E4; reauditar duas vezes não duplica; criar o preço vigente e reauditar remove a pendência; contratos e movimentos de outro contrato não são tocados.
  - Integração: `listarPendencias` filtra por `cdContrato` e por `cdRegional` (pela relação com o contrato) e respeita a ordem.
  - Controller: `GET /pendencias?cdRegional=a%20b` responde 400; filtros válidos são repassados; parâmetro desconhecido responde 400.
  - Aceitação: o seed ganha o contrato C-013 (LIMP, Sul) com um boletim executado em 05/01/2026, LPU começando em 01/02/2026, uma fatura de R$ 100 por m²; resultado: nenhuma exceção e uma pendência `SEM_PRECO_VIGENTE`. Os conjuntos de exceções dos contratos C-001 a C-012 e a contagem total de exceções (12) não mudam; a idempotência do seed continua valendo com 13 contratos (ajustar o guarda do seed para o novo total).
- [x] **Step 2: Ver falhar.** `npm test` e `npm run test:int`.
- [x] **Step 3: Implementar.** Migração e modelo; `persistir` grava e apaga pendências na mesma transação e sob o mesmo lock de auditoria; novo método de listagem e rota; seed e README (documentar `GET /pendencias`).
- [x] **Step 4: Verificar.** `npx prisma validate`, `npx tsc --noEmit`, `npm test`, `npm run test:int` passam; a partir de um estado limpo no Docker, `GET /excecoes` continua com as 12 exceções por código e `GET /pendencias` devolve 1 item (C-013); anexar a saída bruta ao relatório.
- [x] **Step 5: Commit** `feat: persist and list pending items without a valid price`.
