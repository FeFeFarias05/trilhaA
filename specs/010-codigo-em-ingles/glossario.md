# Glossário português → inglês (spec 010)

Fonte única para renomear o código da trilhaA e da trilhaB. Cada tabela lista o nome atual em português e o nome novo em inglês. Se um nome não aparece aqui, ele já estava em inglês ou é texto para o usuário (que continua em português).

## Termos fixos do domínio

| português | english |
|---|---|
| exceção | exception |
| pendência | pending item |
| vigência | term |
| saldo | balance |
| medição, boletim | measurement |
| competência (data de execução do serviço) | service date |
| minuta | draft |
| sugestão | suggestion |
| regional | region |
| decisão | decision |
| contrato | contract |
| fatura | invoice |
| lançamento | entry |
| cláusula | clause |
| extração | extraction |
| ingestão | ingestion |
| auditoria | audit |
| gravidade | severity |
| papel, papéis | role, roles |
| memória de cálculo | calculation memo |
| movimento (linha de fatura) | movement |
| estorno | reversal |
| teto | ceiling |
| aditivo | addendum |
| prorrogação | extension |
| encerramento antecipado | early termination |
| corte (data de encerramento) | cutoff |
| trecho | excerpt |
| anexo | attachment |
| gestor | manager |

Observação: a spec cita `cdRegional → regionalCode` como exemplo; vale o termo fixo `regional → region`, então o nome final é `regionCode`.

## O que continua em português

- Mensagens de erro e textos mostrados ao usuário (inclusive o texto de `regra`, `passos` e `resultado` da memória de cálculo, e os nomes de status em `NOME_DO_STATUS`).
- Esquema `origem` no banco: tabelas e colunas do PDF. No Prisma os modelos e campos ganham nome em inglês com `@map`/`@@map` para o nome original.
- Valores de dados que são códigos do domínio vindos da origem ou do seed: códigos de contrato (`C-001`), regionais (`Sul`, `NORDESTE`), categorias (`LIMPEZA`), códigos de exceção `E1`…`E8`, `tp_documento` (`CONTRATO`, `OBS_JURIDICA`), prefixo `OBS-`, ids de anexo (`GED-…`), valores de `tp_movimento` na origem (`FATURA`, `ESTORNO`, convertidos na ingestão), decisor `sistema`/`seed`, a origem do mock (`mock: leitor de padrões`).
- Documentação, migrações antigas e commits antigos.

## Rotas HTTP

| método | português | english |
|---|---|---|
| GET | `/health` | `/health` |
| GET | `/excecoes?cdContrato&cdRegional` | `/exceptions?contractCode&regionCode` |
| GET | `/pendencias?cdContrato&cdRegional` | `/pending-items?contractCode&regionCode` |
| POST | `/auditoria/:cdContrato` | `/audit/:contractCode` |
| GET | `/excecoes/:id/workspace` | `/exceptions/:id/workspace` |
| POST | `/excecoes/:id/decisoes` | `/exceptions/:id/decisions` |
| GET | `/excecoes/:id/decisoes` | `/exceptions/:id/decisions` |
| GET | `/contratos/:cdContrato/contexto` | `/contracts/:contractCode/context` |
| GET | `/sugestoes?situacao=PENDENTE\|DECIDIDA` | `/suggestions?state=PENDING\|DECIDED` |
| GET | `/sugestoes/:id/decisoes` | `/suggestions/:id/decisions` |
| POST | `/sugestoes/:id/decisao` | `/suggestions/:id/decision` |
| GET | `/extracao/falhas` | `/extraction/failures` |
| POST | `/extracao/documentos/:idAnexo/tentar-de-novo` | `/extraction/documents/:attachmentId/retry` |

## Campos do JSON da API

### Exceção (`GET /exceptions`, `exception` do workspace)

| português | english |
|---|---|
| id | id |
| cdContrato | contractCode |
| cdRegional | regionCode |
| idMovimento | movementId |
| codigo | code |
| gravidade | severity |
| sentido | direction |
| valorCobrado | chargedAmount |
| valorDevido | dueAmount |
| diferenca | difference |
| status | status |
| obsoleta | obsolete |
| memoriaCalculo | calculationMemo |

### Memória de cálculo (`calculationMemo`, e `memo` na resposta de `POST /audit/:contractCode`)

| português | english |
|---|---|
| regra | rule |
| entradas | inputs |
| passos | steps |
| resultado | result |

Chaves dentro de `inputs`:

| português | english |
|---|---|
| vlUnitarioCobrado | chargedUnitPrice |
| precoVigente | currentPrice |
| qtdMedida | measuredQuantity |
| pctSlaAtingido | slaAchievedPct |
| slaMetaPct | slaTargetPct |
| valorDevidoExato | exactDueAmount |
| valorDevidoArredondado | roundedDueAmount |
| vlTotalMovimento | movementTotal |
| qtdFaturada | invoicedQuantity |
| idBoletimRef | measurementRefId |
| nrDocMiro | miroDocNumber |
| tetoTotal | totalCeiling |
| saldoApos | balanceAfter |
| ordem | sequence |
| dtEmissaoNf | invoiceIssueDate |
| cdContrato | contractCode |
| somaFaturas | invoicesTotal |
| somaEstornos | reversalsTotal |
| motivo | reason |
| dtExecucaoServico | serviceDate |
| idBoletim | measurementId |
| corte | cutoff |
| prazoResidualDias | residualPeriodDays |
| limiteResidual | residualLimit |

Valores de `inputs.reason` na E2: `ANTES_DO_INICIO → BEFORE_START`, `APOS_FIM → AFTER_END`, `SUSPENSO → SUSPENDED`, `APOS_CORTE → AFTER_CUTOFF`. Na E6 o `reason` é texto para o usuário e fica em português.

### Auditoria (`POST /audit/:contractCode`)

| português | english |
|---|---|
| excecoes | exceptions |
| excecoes[].memoria | exceptions[].memo |
| pendencias | pendingItems |
| pendencias[].idMovimento | pendingItems[].movementId |
| pendencias[].motivo | pendingItems[].reason |

Os demais campos de `exceptions[]` seguem a tabela da exceção (`code`, `severity`, `movementId`, `direction`, `chargedAmount`, `dueAmount`, `difference`).

### Pendência (`GET /pending-items`)

| português | english |
|---|---|
| id | id |
| cdContrato | contractCode |
| cdRegional | regionCode |
| idMovimento | movementId |
| nrDocMiro | miroDocNumber |
| linha | line |
| idBoletimRef | measurementRefId |
| motivo | reason |

### Decisão da exceção (`POST/GET /exceptions/:id/decisions`)

Pedido:

| português | english |
|---|---|
| acao | action |
| statusEsperado | expectedStatus |
| motivo | reason |
| comentario | comment |

Resposta do POST: `{ id, cdRegional → regionCode, status, decisao → decision }`. Resposta do GET: `{ id, regionCode, status, decisoes → decisions }`. Cada decisão:

| português | english |
|---|---|
| acao | action |
| motivo | reason |
| comentario | comment |
| decisor | decider |
| dtDecisao | decidedAt |

### Workspace (`GET /exceptions/:id/workspace`)

| português | english |
|---|---|
| excecao | exception |
| competencia | serviceDate |
| linhaDoTempo | timeline |
| linhaDoTempo.dtInicio | timeline.startDate |
| linhaDoTempo.dtFimOriginal | timeline.originalEndDate |
| linhaDoTempo.eventos | timeline.events |
| linhaDoTempo.precos | timeline.prices |
| linhaDoTempo.vigenteNaCompetencia | timeline.termAtServiceDate |
| vigenteNaCompetencia.fimEfetivo | termAtServiceDate.effectiveEnd |
| vigenteNaCompetencia.dataCorte | termAtServiceDate.cutoffDate |
| vigenteNaCompetencia.suspenso | termAtServiceDate.suspended |
| vigenteNaCompetencia.idEventosAplicados | termAtServiceDate.appliedEventIds |
| vigenteNaCompetencia.precoVigente | termAtServiceDate.currentPrice |
| clausula | clause |
| clausula.tipo / texto / nmArquivo | clause.type / text / fileName |
| semClausula | noClauseReason |

Evento da linha do tempo: `id`, `tipo → type`, `origem → source`, `status`, `dtInicio → startDate`, `dtFim → endDate`, `valor → amount`, `trechoLiteral → literalExcerpt`.

Preço: `idSeq → seqId`, `vlUnitario → unitPrice`, `dtInicioVigencia → termStartDate`, `dtFimVigencia → termEndDate`, `nrAditivoOrigem → sourceAddendumNumber`.

### Contexto do contrato (`GET /contracts/:contractCode/context`)

| português | english |
|---|---|
| contrato | contract |
| contrato.cdContrato | contract.contractCode |
| contrato.cdCategoria | contract.categoryCode |
| contrato.cdRegional | contract.regionCode |
| contrato.dtInicio | contract.startDate |
| contrato.dtFimOriginal | contract.originalEndDate |
| contrato.dtFimEfetivo | contract.effectiveEndDate |
| contrato.vlTetoInicial | contract.initialCeiling |
| contrato.saldo | contract.balance |
| saldo.tetoTotal | balance.totalCeiling |
| saldo.consumido | balance.consumed |
| saldo.disponivel | balance.available |
| eventos[] (`tipo`, `origem`, `dtInicio`, `dtFim`, `valor`, `trechoLiteral`) | events[] (`type`, `source`, `startDate`, `endDate`, `amount`, `literalExcerpt`) |
| precos[] (`cdItemServico`, `vlUnitario`, `dtInicioVigencia`, `dtFimVigencia`, `nrAditivoOrigem`) | prices[] (`serviceItemCode`, `unitPrice`, `termStartDate`, `termEndDate`, `sourceAddendumNumber`) |
| clausulas[] (`tipo`, `nrAditivo`, `texto`) | clauses[] (`type`, `addendumNumber`, `text`) |
| excecoes[] (`codigo`, `competencia`, `valorCobrado`, `valorDevido`, `diferenca`, `sentido`) | exceptions[] (`code`, `serviceDate`, `chargedAmount`, `dueAmount`, `difference`, `direction`) |
| truncado (`eventos`, `precos`, `clausulas`, `excecoes`) | truncated (`events`, `prices`, `clauses`, `exceptions`) |

### Sugestão (`GET /suggestions`, resposta de `POST /suggestions/:id/decision`)

| português | english |
|---|---|
| id | id |
| cdContrato | contractCode |
| cdRegional | regionCode |
| tipo | type |
| dtInicio | startDate |
| dtFim | endDate |
| valor | amount |
| trechoLiteral | literalExcerpt |
| nmArquivo | fileName |
| origemExtracao | extractionSource |
| status | status |
| decididoPor | decidedBy |
| dtDecisao | decidedAt |
| motivoRejeicao | rejectionReason |
| comentarioDecisao | decisionComment |

Pedido de `POST /suggestions/:id/decision`: `acao → action`, `motivo → reason`, `comentario → comment`. Histórico (`GET /suggestions/:id/decisions`): `{ id, regionCode, status, decisions: [{ action, reason, comment, decider, decidedAt }] }`.

### Extração

`GET /extraction/failures`: `idAnexo → attachmentId`, `cdContrato → contractCode`, `cdRegional → regionCode`, `nmArquivo → fileName`, `tentativas → attempts`, `erro → error`, `atualizadoEm → updatedAt`.

`POST /extraction/documents/:attachmentId/retry`: `{ idAnexo → attachmentId, status: PENDENTE → PENDING }`.

Códigos de `error`: `INTERNO → INTERNAL`, `DESCONHECIDO → UNKNOWN`, `RESPOSTA_VAZIA → EMPTY_RESPONSE`, `RESPOSTA_INVALIDA → INVALID_RESPONSE`, `REDE → NETWORK`; `TIMEOUT` e `HTTP_<status>` não mudam.

Resposta pedida ao Gemini: `eventos → events`, `tipo → type`, `dtInicio → startDate`, `dtFim → endDate`, `valor → amount`, `trecho → excerpt`.

## Valores de enum e códigos

| português | english |
|---|---|
| AUDITOR | AUDITOR |
| GESTOR | MANAGER |
| ADITIVO_FINANCEIRO | FINANCIAL_ADDENDUM |
| PRORROGACAO | EXTENSION |
| SUSPENSAO | SUSPENSION |
| ENCERRAMENTO_ANTECIPADO | EARLY_TERMINATION |
| ESTRUTURADA | STRUCTURED |
| IA | AI |
| APROVAR | APPROVE |
| REJEITAR | REJECT |
| REABRIR | REOPEN |
| OBSOLETAR | MARK_OBSOLETE |
| SUGERIDO | SUGGESTED |
| APROVADO, APROVADA | APPROVED |
| REJEITADO, REJEITADA | REJECTED |
| OBSOLETO | OBSOLETE |
| ABERTA | OPEN |
| FATURA | INVOICE |
| ESTORNO | REVERSAL |
| ALTA | HIGH |
| MEDIA | MEDIUM |
| BAIXA | LOW |
| A_MAIOR | ABOVE |
| A_MENOR | BELOW |
| SEM_PRECO_VIGENTE | NO_PRICE_IN_FORCE |
| PRECO_NEGOCIADO_FORA_DA_LPU | PRICE_NEGOTIATED_OUTSIDE_LPU |
| MEDICAO_CORRIGIDA_EM_CAMPO | MEASUREMENT_CORRECTED_IN_FIELD |
| ADITIVO_NAO_REGISTRADO | ADDENDUM_NOT_RECORDED |
| ERRO_DE_CADASTRO_NA_ORIGEM | SOURCE_RECORD_ERROR |
| OUTRO | OTHER |
| PRAZO | TERM |
| PRECO | PRICE |
| SLA | SLA |
| TETO | CEILING |
| DATA_ERRADA | WRONG_DATE |
| TIPO_ERRADO | WRONG_TYPE |
| NAO_E_EVENTO | NOT_AN_EVENT |
| TRECHO_NAO_SUSTENTA | EXCERPT_DOES_NOT_SUPPORT |
| PENDENTE | PENDING |
| PROCESSANDO | PROCESSING |
| EXTRAIDO | EXTRACTED |
| FALHOU | FAILED |
| DECIDIDA | DECIDED |
| MOVIMENTO, CONTRATO (tipo de detector) | MOVEMENT, CONTRACT |
| FORMATO | FORMAT |
| DATAS_INVALIDAS | INVALID_DATES |
| TRECHO_AUSENTE | EXCERPT_MISSING |
| TIPO_FORA_DO_TRECHO | TYPE_NOT_IN_EXCERPT |
| DADO_FORA_DO_TRECHO | DATA_NOT_IN_EXCERPT |
| REPETIDO | DUPLICATE |
| PROPORCIONAL (regra de desconto de SLA) | PROPORTIONAL |
| MEIO_PARA_CIMA (regra de arredondamento) | HALF_UP |

## Token JWT (assinado pelo BFF da trilhaB)

| português | english |
|---|---|
| claim `papel` | claim `role` |
| claim `regional` | claim `region` |
| `GESTOR` | `MANAGER` |

`iss` (`trilha-bff`) e `aud` (`trilha-a-api`) não mudam.

## Variáveis de ambiente e scripts

As variáveis de ambiente já estão em inglês e não mudam. Scripts do `package.json`:

| português | english |
|---|---|
| `npm run db:papeis` | `npm run db:roles` |
| `npm run token:teste -- AUDITOR <regional> \| GESTOR` | `npm run token:test -- AUDITOR <region> \| MANAGER` |
| `scripts/token-teste.js` | `scripts/test-token.js` |
| `dist/prisma/provisionar-papeis` | `dist/prisma/provision-roles` |

## Banco de dados

### Esquema próprio

`auditoria → audit` (migração de renomeação, sem perda de dados). O esquema `origem` não muda.

### Tabelas e colunas do esquema `audit`

| tabela pt → en | colunas pt → en |
|---|---|
| categoria → category | cd_categoria → category_code, nm_categoria → category_name, sla_meta_pct → sla_target_pct, regra_desconto_sla → sla_discount_rule, regra_arredondamento → rounding_rule, prazo_residual_dias → residual_period_days |
| contrato → contract | cd_contrato → contract_code, cd_categoria → category_code, cd_regional → region_code, dt_inicio → start_date, dt_fim_original → original_end_date, vl_teto_inicial → initial_ceiling |
| documento_ged → ged_document | id_anexo → attachment_id, cd_contrato → contract_code, tp_documento → document_type, nm_arquivo → file_name, dt_upload → upload_date, conteudo_texto → text_content |
| extracao_documento → document_extraction | id_anexo → attachment_id, hash_texto → text_hash, tentativas → attempts, erro → error, sugeridos → suggested_count, descartes → discards, modelo → model, atualizado_em → updated_at |
| evento_contratual → contract_event | cd_contrato → contract_code, id_anexo → attachment_id, tipo → type, dt_inicio → start_date, dt_fim → end_date, valor → amount, origem → source, decidido_por → decided_by, dt_decisao → decided_at, motivo_rejeicao → rejection_reason, comentario_decisao → decision_comment, origem_extracao → extraction_source, trecho_literal → literal_excerpt |
| preco_lpu → lpu_price | id_seq → seq_id, cd_contrato → contract_code, cd_item_servico → service_item_code, vl_unitario → unit_price, dt_inicio_vigencia → term_start_date, dt_fim_vigencia → term_end_date, nr_aditivo_origem → source_addendum_number |
| medicao → measurement | id_boletim → measurement_id, cd_contrato → contract_code, cd_item_servico → service_item_code, dt_execucao_servico → service_date, dt_aprovacao_campo → field_approval_date, qtd_medida → measured_quantity, pct_sla_atingido → sla_achieved_pct |
| movimento_fatura → invoice_movement | nr_doc_miro → miro_doc_number, linha → line, cd_contrato → contract_code, id_boletim_ref → measurement_ref_id, tp_movimento → movement_type, dt_emissao_nf → invoice_issue_date, qtd_faturada → invoiced_quantity, vl_unitario_cobrado → charged_unit_price, vl_total_movimento → movement_total |
| saldo_contrato → contract_balance | cd_contrato → contract_code, teto_total → total_ceiling, consumido → consumed, versao → version |
| lancamento_saldo → balance_entry | cd_contrato → contract_code, id_movimento → movement_id, valor_assinado → signed_amount, saldo_apos → balance_after, ordem → sequence |
| excecao → exception | cd_contrato → contract_code, id_movimento → movement_id, codigo → code, gravidade → severity, sentido → direction, valor_cobrado → charged_amount, valor_devido → due_amount, diferenca → difference, obsoleta → obsolete, memoria_calculo → calculation_memo |
| pendencia → pending_item | cd_contrato → contract_code, id_movimento → movement_id, motivo → reason |
| decisao_excecao → exception_decision | id_excecao → exception_id, decisor → decider, decisao → decision, motivo → reason, comentario → comment, dt_decisao → decided_at |
| decisao_sugestao → suggestion_decision | id_evento → event_id, decisor → decider, decisao → decision, motivo → reason, comentario → comment, dt_decisao → decided_at |
| clausula → clause | cd_contrato → contract_code, tipo → type, nr_aditivo → addendum_number, texto → text, id_anexo → attachment_id |

Colunas `id` e `status` não mudam. Chaves primárias, estrangeiras, índices e sequências seguem o padrão do Prisma com os nomes novos (ex.: `contrato_pkey → contract_pkey`, `excecao_id_movimento_codigo_key → exception_movement_id_code_key`, `evento_contratual_id_seq → contract_event_id_seq`).

### Tipos enum do esquema `audit`

| português | english |
|---|---|
| TipoEvento | EventType |
| OrigemEvento | EventSource |
| AcaoSugestao | SuggestionAction |
| StatusEvento | EventStatus |
| TipoMovimento | MovementType |
| CodigoExcecao | ExceptionCode |
| Gravidade | Severity |
| Sentido | Direction |
| StatusExcecao | ExceptionStatus |
| MotivoPendencia | PendingItemReason |
| DecisaoAuditor | AuditorDecision |
| MotivoRejeicao | RejectionReason |
| TipoClausula | ClauseType |
| MotivoRejeicaoSugestao | SuggestionRejectionReason |
| StatusExtracao | ExtractionStatus |

Os valores seguem a tabela "Valores de enum e códigos".

### Funções, triggers e restrições

| português | english |
|---|---|
| função `impedir_mudanca_de_decisao` | `prevent_decision_change` |
| trigger `decisao_de_evento_imutavel` | `immutable_event_decision` |
| check `decisao_sugestao_comentario_tamanho` | `suggestion_decision_comment_length` |
| check `evento_contratual_comentario_tamanho` | `contract_event_comment_length` |

A mensagem `decisão de evento contratual não pode ser alterada` continua em português.

### Valores gravados que mudam na migração

- `category.sla_discount_rule`: `PROPORCIONAL → PROPORTIONAL`; `category.rounding_rule`: `MEIO_PARA_CIMA → HALF_UP` (inclusive os defaults).
- `document_extraction.error`: códigos da seção de extração.
- `document_extraction.discards`: chaves `FORMATO`, `DATAS_INVALIDAS`, `TRECHO_AUSENTE`, `TIPO_FORA_DO_TRECHO`, `DADO_FORA_DO_TRECHO`, `REPETIDO` pelos nomes da tabela de códigos.
- `exception.calculation_memo`: chaves da memória de cálculo e de `inputs`, e os códigos de `inputs.reason` da E2.

### Modelos Prisma

| português | english | tabela no banco |
|---|---|---|
| Categoria | Category | audit.category |
| Contrato | Contract | audit.contract |
| ExtracaoDocumento | DocumentExtraction | audit.document_extraction |
| DocumentoGed | GedDocument | audit.ged_document |
| EventoContratual | ContractEvent | audit.contract_event |
| PrecoLpu | LpuPrice | audit.lpu_price |
| Medicao | Measurement | audit.measurement |
| MovimentoFatura | InvoiceMovement | audit.invoice_movement |
| SaldoContrato | ContractBalance | audit.contract_balance |
| LancamentoSaldo | BalanceEntry | audit.balance_entry |
| Excecao | Exception | audit.exception |
| Pendencia | PendingItem | audit.pending_item |
| DecisaoExcecao | ExceptionDecision | audit.exception_decision |
| DecisaoSugestao | SuggestionDecision | audit.suggestion_decision |
| Clausula | Clause | audit.clause |
| TbContratosMestre | SourceContract | origem.tb_contratos_mestre |
| TbItensLpuOrigem | SourceLpuItem | origem.tb_itens_lpu_origem |
| TbMedicoesCampo | SourceFieldMeasurement | origem.tb_medicoes_campo |
| TbFaturasSap | SourceSapInvoice | origem.tb_faturas_sap |
| TbAnexosGed | SourceGedAttachment | origem.tb_anexos_ged |

Campos dos modelos próprios: o nome em camelCase da coluna nova (ex.: `cdContrato → contractCode`, `memoriaCalculo → calculationMemo`). Relações: `contratos → contracts`, `categoria → category`, `documentos → documents`, `eventos → events`, `precos → prices`, `medicoes → measurements`, `movimentos → movements`, `saldo → balance`, `lancamentos → entries`, `excecoes → exceptions`, `pendencias → pendingItems`, `clausulas → clauses`, `extracao → extraction`, `documento → document`, `contrato → contract`, `medicao → measurement`, `lancamento → entry`, `decisoes → decisions`, `excecao → exception`, `evento → event`, `movimento → movement`. Chave composta `nrDocMiro_linha → miroDocNumber_line`.

Campos dos modelos de origem (com `@map` para a coluna original):

| coluna em `origem` | campo Prisma |
|---|---|
| cd_contrato | contractCode |
| cd_categoria | categoryCode |
| cd_regional | regionCode |
| dt_inicio_orig | originalStartDate |
| dt_fim_orig | originalEndDate |
| dt_prorrogacao_fim | extensionEndDate |
| vl_teto_inicial | initialCeiling |
| vl_aditivo_1 | addendum1Amount |
| vl_aditivo_2 | addendum2Amount |
| vl_saldo_calculado | calculatedBalance |
| ds_obs_juridica | legalNotes |
| id_seq | seqId |
| cd_item_servico | serviceItemCode |
| vl_unitario | unitPrice |
| dt_inicio_vigencia | termStartDate |
| dt_fim_vigencia | termEndDate |
| nr_aditivo_origem | sourceAddendumNumber |
| id_boletim | measurementId |
| dt_execucao_servico | serviceDate |
| dt_aprovacao_campo | fieldApprovalDate |
| qtd_medida | measuredQuantity |
| pct_sla_atingido | slaAchievedPct |
| nr_doc_miro | miroDocNumber |
| id_boletim_ref | measurementRefId |
| tp_movimento | movementType |
| dt_emissao_nf | invoiceIssueDate |
| qtd_faturada | invoicedQuantity |
| vl_unitario_cobrado | chargedUnitPrice |
| vl_total_movimento | movementTotal |
| id_anexo | attachmentId |
| tp_documento | documentType |
| nm_arquivo | fileName |
| dt_upload | uploadDate |
| conteudo_extraido_txt | extractedText |

## Pastas e arquivos (`src/`)

| português | english |
|---|---|
| `auth/constantes-token.ts` | `auth/token-constants.ts` |
| `auth/escopo-da-regional.ts` | `auth/region-scope.ts` |
| `auth/papel.guard.ts` | `auth/role.guard.ts` |
| `auth/token-teste.ts` | `auth/test-token.ts` |
| `auth/usuario-autenticado.ts` | `auth/authenticated-user.ts` |
| `dominio/` | `domain/` |
| `dominio/data-origem.ts` | `domain/source-date.ts` |
| `dominio/dinheiro.ts` | `domain/money.ts` |
| `dominio/regras-categoria.ts` | `domain/category-rules.ts` |
| `vigencia/` | `term/` |
| `vigencia/preco.ts` | `term/price.ts` |
| `vigencia/vigencia.ts` | `term/term.ts` |
| `saldo/` | `balance/` |
| `saldo/lancamentos.ts` | `balance/entries.ts` |
| `saldo/saldo.module.ts`, `saldo.service.ts` | `balance/balance.module.ts`, `balance.service.ts` |
| `excecoes/` | `exceptions/` |
| `excecoes/auditoria.service.ts` | `exceptions/audit.service.ts` |
| `excecoes/detectores/` (`item`, `saldo`, `vigencia`) | `exceptions/detectors/` (`item`, `balance`, `term`) |
| `excecoes/dto/contrato-param.dto.ts` | `exceptions/dto/contract-param.dto.ts` |
| `excecoes/dto/listar-excecoes.dto.ts` | `exceptions/dto/list-exceptions.dto.ts` |
| `excecoes/excecao-publica.ts` | `exceptions/public-exception.ts` |
| `excecoes/excecoes.controller.ts`, `excecoes.module.ts` | `exceptions/exceptions.controller.ts`, `exceptions.module.ts` |
| `excecoes/executar-detectores.ts` | `exceptions/run-detectors.ts` |
| `excecoes/gravidade.ts` | `exceptions/severity.ts` |
| `excecoes/privacidade.ts` | `exceptions/privacy.ts` |
| `excecoes/registro-detectores.ts` | `exceptions/detector-registry.ts` |
| `excecoes/tipos.ts` | `exceptions/types.ts` |
| `decisoes/` | `decisions/` |
| `decisoes/decidir.dto.ts` | `decisions/decide.dto.ts` |
| `decisoes/decisoes.service.ts` | `decisions/decisions.service.ts` (+ `decisions.controller.ts`, `decisions.module.ts`) |
| `decisoes/transicao.ts` | `decisions/transition.ts` |
| `contratos/` | `contracts/` (+ `contracts.module.ts`) |
| `sugestoes/` | `suggestions/` (+ `suggestions.module.ts`) |
| `sugestoes/decidir-sugestao.dto.ts` | `suggestions/decide-suggestion.dto.ts` |
| `sugestoes/id-anexo-param.dto.ts` | `extraction/attachment-id-param.dto.ts` |
| `extracao/` | `extraction/` (+ `extraction.controller.ts`, `extraction.module.ts`) |
| `extracao/conferir.ts` | `extraction/verify.ts` |
| `extracao/extracao.service.ts`, `extracao.worker.ts` | `extraction/extraction.service.ts`, `extraction.worker.ts` |
| `extracao/leitor-de-padroes.ts` | `extraction/pattern-reader.ts` |
| `extracao/mascarar.ts` | `extraction/mask.ts` |
| `extracao/sugestao.ts` | `extraction/suggestion.ts` |
| `ingestao/` | `ingestion/` |
| `workspace/clausula-do-alerta.ts` | `workspace/alert-clause.ts` (+ `workspace.controller.ts`, `workspace.module.ts`) |
| `prisma/provisionar-papeis.ts` | `prisma/provision-roles.ts` |
| `prisma/papeis.int-spec.ts` | `prisma/roles.int-spec.ts` |
| `seed/bordas.int-spec.ts` | `seed/edge-cases.int-spec.ts` |
| `seed/clausulas.ts` | `seed/clauses.ts` |
| `seed/dados.ts` | `seed/data.ts` |

Os testes acompanham o arquivo testado (`*.spec.ts`, `*.int-spec.ts`).

## Módulos Nest

Um módulo por feature; o `AppModule` só importa módulos.

| módulo | controllers | providers |
|---|---|---|
| AuthModule | — | JwtAuthGuard, RoleGuard (guards globais) |
| PrismaModule | — | PrismaService (global) |
| HealthModule | HealthController | — |
| BalanceModule | — | BalanceService |
| ExceptionsModule | ExceptionsController (`/exceptions`, `/pending-items`, `/audit`) | AuditService, DetectorRegistry |
| DecisionsModule | DecisionsController (`/exceptions/:id/decisions`) | DecisionsService |
| WorkspaceModule | WorkspaceController (`/exceptions/:id/workspace`) | WorkspaceService |
| ContractsModule | ContractsController (`/contracts`) | ContractsService |
| SuggestionsModule | SuggestionsController (`/suggestions`) | SuggestionsService |
| ExtractionModule | ExtractionController (`/extraction`) | ExtractionService, ExtractionWorker |
| IngestionModule | — | IngestionService |

## Identificadores do código

Todo identificador em português de `src/` e `scripts/` (variáveis, funções, classes, tipos, constantes, propriedades, parâmetros, inclusive nos testes). A troca vale para o identificador inteiro.

| português | english |
|---|---|
| ABERTA | OPEN |
| acao | action |
| aceitas | accepted |
| achada | found |
| achou | orNotFound |
| acumulado | runningTotal |
| aditivo | addendum |
| aditivo1 | addendum1 |
| aditivoDoPreco | priceAddendum |
| aditivos | addenda |
| ADITIVO_FINANCEIRO | FINANCIAL_ADDENDUM |
| agora | nowSeconds |
| ALTA | HIGH |
| alvo | target |
| anexo | attachment |
| AnexoSeed | AttachmentSeed |
| ANO | YEAR |
| ano | year |
| anterior | previous |
| antes | before |
| ANTES_DO_INICIO | BEFORE_START |
| antiga | oldOne |
| antigo | old |
| APOS_CORTE | AFTER_CUTOFF |
| APOS_FIM | AFTER_END |
| APROVADA | APPROVED |
| APROVADO | APPROVED |
| aprovados | approved |
| APROVAR | APPROVE |
| aprovarDecisoesAntigas | approveOldDecisions |
| arquivo | file |
| arredondado | rounded |
| Arredondamento | Rounding |
| arredondamentos | roundings |
| arredondar | round |
| arredondarCentavos | roundCents |
| assinarToken | signToken |
| assinatura | signature |
| ativas | active |
| atuais | currentEvents |
| atual | current |
| atualizadoEm | updatedAt |
| AUDIENCIA_TOKEN | TOKEN_AUDIENCE |
| auditar | audit |
| auditoria | auditService |
| AuditoriaService | AuditService |
| auditorSul | southAuditor |
| avaliacao | evaluation |
| avaliarVigencia | evaluateTerm |
| BAIXA | LOW |
| boletim | measurement |
| boletimRef | measurementRef |
| boletins | measurementsById |
| buscar | lookup |
| cabecalho | header |
| calcularLancamentos | calculateEntries |
| caminho | path |
| campo | field |
| campos | fields |
| capturar | capture |
| casas | places |
| CASOS | CASES |
| categoria | category |
| CATEGORIAS | CATEGORIES |
| categorias | categories |
| CategoriaSeed | CategorySeed |
| cd | code |
| cdCategoria | categoryCode |
| cdContrato | contractCode |
| cdItemServico | serviceItemCode |
| cdRegional | regionCode |
| centavos | cents |
| chamar | request |
| chave | key |
| CHAVE_PAPEIS | ROLES_KEY |
| CHAVE_PUBLICO | IS_PUBLIC_KEY |
| clausula | clause |
| clausulaDoAlerta | clauseForAlert |
| ClausulaFonte | SourceClause |
| ClausulaMostrada | ShownClause |
| clausulas | clauses |
| clausulasDe | clausesOf |
| ClausulaSeed | ClauseSeed |
| cobrado | charged |
| cobre | covers |
| codigo | code |
| CodigoExcecao | ExceptionCode |
| com | withToken |
| comentario | comment |
| comentarioDecisao | decisionComment |
| COMENTARIO_MAX | COMMENT_MAX |
| COMENTARIO_MIN | COMMENT_MIN |
| comparar | compare |
| competencia | serviceDate |
| comum | common |
| comumContrato | commonContract |
| comumMovimento | commonMovement |
| comuns | commons |
| COMUNS_CONTRATO | COMMON_CONTRACT_DETECTORS |
| COMUNS_MOVIMENTO | COMMON_MOVEMENT_DETECTORS |
| conferir | verify |
| configDoAmbiente | configFromEnv |
| ConfigExtracao | ExtractionConfig |
| consolidar | consolidate |
| consumido | consumed |
| contagem | lineCounter |
| contagens | counts |
| contato | contact |
| contem | contains |
| contemDadoPessoal | containsPersonalData |
| contemValor | containsAmount |
| conteudoExtraidoTxt | extractedText |
| conteudoTexto | textContent |
| contexto | context |
| ContextoContrato | ContractContext |
| ContextoMovimento | MovementContext |
| contextos | contexts |
| contrato | contract |
| contratoOrigem | sourceContract |
| ContratoParamDto | ContractParamDto |
| CONTRATOS | CONTRACTS |
| contratos | contracts |
| ContratosController | ContractsController |
| ContratoSeed | ContractSeed |
| ContratosService | ContractsService |
| corpo | body |
| corrigirFatura | fixInvoice |
| corte | cutoff |
| criar | build |
| curto | short |
| dados | parsed |
| DADO_FORA_DO_TRECHO | DATA_NOT_IN_EXCERPT |
| DATA | DATE |
| dataCorte | cutoffDate |
| dataExecucao | serviceDate |
| dataOpcional | optionalDate |
| DataOrigemInvalidaError | InvalidSourceDateError |
| datas | dates |
| DATAS_INVALIDAS | INVALID_DATES |
| dataValida | isValidDate |
| de | from |
| decidida | decided |
| decididoPor | decidedBy |
| decidir | decide |
| DecidirDto | DecideDto |
| DecidirSugestaoDto | DecideSuggestionDto |
| decisao | decision |
| DecisaoAuditor | AuditorDecision |
| decisaoExcecao | exceptionDecision |
| decisaoPublica | publicDecision |
| decisaoSugestao | suggestionDecision |
| decisoes | decisions |
| DecisoesService | DecisionsService |
| decisor | decider |
| depois | after |
| descartar | discard |
| descartes | discards |
| Desconto | Discount |
| desconto | discount |
| descontos | discounts |
| descricao | description |
| DESCRICAO_MOTIVO | REASON_DESCRIPTION |
| DESTINO | TRANSITIONS |
| detectada | hit |
| detectadas | detected |
| detectar | detect |
| detectarEstornoInconsistente | detectInconsistentReversal |
| detectarEstouroSaldo | detectBalanceOverrun |
| detectarFaturaSemBoletim | detectInvoiceWithoutMeasurement |
| detectarForaVigencia | detectOutOfTerm |
| detectarPrecoDivergente | detectPriceMismatch |
| detectarQuantidadeAcimaMedido | detectQuantityAboveMeasured |
| detectarResidualForaDoPrazo | detectLateResidual |
| detectarSlaAbaixoMeta | detectSlaBelowTarget |
| DetectorContrato | ContractDetector |
| detectores | detectors |
| detectoresDe | detectorsFor |
| DetectorMovimento | MovementDetector |
| devido | due |
| dia | day |
| DIA_MS | DAY_MS |
| diferenca | difference |
| dinheiro | money |
| disponivel | available |
| doContrato | fromContract |
| documento | document |
| documentoGed | gedDocument |
| documentos | documents |
| doEvento | fromEvent |
| dsObsJuridica | legalNotes |
| dtAprovacaoCampo | fieldApprovalDate |
| dtDecisao | decidedAt |
| dtEmissaoNf | invoiceIssueDate |
| dtExecucaoServico | serviceDate |
| dtFim | endDate |
| dtFimEfetivo | effectiveEndDate |
| dtFimOrig | originalEndDate |
| dtFimOriginal | originalEndDate |
| dtFimVigencia | termEndDate |
| dtInicio | startDate |
| dtInicioOrig | originalStartDate |
| dtInicioVigencia | termStartDate |
| dtProrrogacao | extensionDate |
| dtProrrogacaoFim | extensionEndDate |
| dtUpload | uploadDate |
| DURACAO_MAXIMA_TOKEN | TOKEN_MAX_AGE |
| emissao | issueDate |
| EMISSOR_TOKEN | TOKEN_ISSUER |
| encerramentoDoCorte | cutoffTermination |
| ENCERRAMENTO_ANTECIPADO | EARLY_TERMINATION |
| encontradas | foundSuggestions |
| encontrar | findException |
| entrada | input |
| entradas | inputs |
| erro | error |
| erroDeFormato | formatError |
| erroDoPedido | requestError |
| escapar | escapeDots |
| escopoDaRegional | regionScope |
| escrita | writer |
| espacos | collapseSpaces |
| especial | special |
| esperado | expected |
| esperar | sleep |
| esperasMs | retryDelaysMs |
| espiao | spy |
| ESQUEMA | SCHEMA |
| esquema | scheme |
| estorno | reversal |
| estornos | reversals |
| evento | event |
| EventoContratual | ContractEvent |
| eventoContratual | contractEvent |
| EventoContratualCreateManyInput | ContractEventCreateManyInput |
| EventoExistente | ExistingEvent |
| EventoFonte | SourceEvent |
| eventoIa | aiEvent |
| EventoIaSeed | AiEventSeed |
| eventos | events |
| EventoVigencia | TermEvent |
| exato | exact |
| Excecao | Exception |
| excecao | exception |
| ExcecaoDetectada | DetectedException |
| excecaoPublica | publicException |
| excecoes | exceptions |
| ExcecoesController | ExceptionsController |
| excecoesGeradas | generatedExceptions |
| ExcecoesModule | ExceptionsModule |
| excedente | surplus |
| excesso | excess |
| execucao | serviceDate |
| executarDetectores | runDetectors |
| executarSeed | runSeed |
| existe | exists |
| existente | existing |
| existentes | existingEvents |
| extenso | longForm |
| extracao | extraction |
| extracaoDocumento | documentExtraction |
| ExtracaoService | ExtractionService |
| ExtracaoWorker | ExtractionWorker |
| extraContrato | extraContract |
| EXTRAIDO | EXTRACTED |
| extrair | extract |
| extrairComGemini | extractWithGemini |
| extrairComMock | extractWithMock |
| extrairDocumento | extractDocument |
| extrairUsuario | extractUser |
| extraMovimento | extraMovement |
| falha | failure |
| FalhaExtracao | ExtractionFailure |
| falhas | failures |
| FALHOU | FAILED |
| fatura | invoice |
| faturas | invoices |
| filtro | filter |
| filtros | filters |
| filtrosDoEscopo | scopedFilters |
| fim | end |
| fimEfetivo | effectiveEnd |
| fins | ends |
| formas | forms |
| formasDaData | dateForms |
| formasDoValor | amountForms |
| FORMATO | FORMAT |
| formatoValido | hasValidFormat |
| fracao | fraction |
| frases | sentences |
| geminiResponde | geminiReplies |
| gestor | manager |
| gestorToken | managerToken |
| Gravidade | Severity |
| gravidade | severity |
| GRAVIDADE_POR_CODIGO | SEVERITY_BY_CODE |
| grupo | group |
| grupos | groups |
| hashTexto | textHash |
| historico | history |
| idAnexo | attachmentId |
| IdAnexoParamDto | AttachmentIdParamDto |
| idBoletim | measurementId |
| idBoletimRef | measurementRefId |
| idDe | idOf |
| idDocumentoContrato | contractDocumentId |
| idEvento | eventId |
| idEventosAplicados | appliedEventIds |
| idExcecao | exceptionId |
| idMovimento | movementId |
| idSeq | seqId |
| iguais | equalStarts |
| incluir | withRelations |
| indice | index |
| ingerir | ingest |
| ingerirEm | ingestIn |
| IngestaoModule | IngestionModule |
| IngestaoService | IngestionService |
| inicio | start |
| inserirOrigem | insertSource |
| INSTRUCAO | INSTRUCTION |
| inteiro | integer |
| INTERVALO_MS | INTERVAL_MS |
| itemDe | itemOf |
| janela | termWindow |
| JUSTIFICATIVA | JUSTIFICATION |
| lancamento | entry |
| LancamentoCalculado | CalculatedEntry |
| lancamentos | entries |
| lancamentoSaldo | balanceEntry |
| lancs | balanceEntries |
| lerPadroes | readPatterns |
| lerResposta | readResponse |
| liberarPresos | releaseStuck |
| limite | limit |
| limiteResidual | residualLimit |
| LIMITES | LIMITS |
| limpar | clean |
| linha | line |
| linhaDoTempo | timeline |
| linhas | rows |
| lista | list |
| listar | list |
| ListarExcecoesDto | ListExceptionsDto |
| listarPendencias | listPendingItems |
| ListarSugestoesDto | ListSuggestionsDto |
| localizar | locate |
| longo | longComment |
| maio | may |
| MAIOR_ID | MAX_ID |
| mapa | map |
| marcarPendentes | markPending |
| mascarar | mask |
| MEDIA | MEDIUM |
| medicao | measurement |
| MedicaoDado | MeasurementData |
| medicoes | measurements |
| MEIO_PARA_CIMA | HALF_UP |
| melhor | best |
| memoria | memo |
| MemoriaCalculo | CalculationMemo |
| memoriaCalculo | calculationMemo |
| menor | smallest |
| mes | month |
| MESES | MONTHS |
| meta | target |
| milhar | thousands |
| modelo | model |
| modo | mode |
| modulo | testModule |
| montar | build |
| montarWorkspace | buildWorkspace |
| motivo | reason |
| motivoDa | reasonOf |
| MotivoDescarte | DiscardReason |
| MotivoInvalido | OutOfTermReason |
| MotivoPendencia | PendingItemReason |
| MotivoRejeicao | RejectionReason |
| motivoRejeicao | rejectionReason |
| MotivoRejeicaoSugestao | SuggestionRejectionReason |
| movimento | movement |
| movimentoFatura | invoiceMovement |
| MovimentoFaturaDado | InvoiceMovementData |
| movimentos | movements |
| MovimentoSaldo | BalanceMovement |
| MovimentoSeed | MovementSeed |
| naoAutorizado | unauthorized |
| naoDetectadas | notDetected |
| naoEncontrada | notFound |
| naoEncontrado | notFound |
| NEGADO | DENIED |
| nmArquivo | fileName |
| nmCategoria | categoryName |
| nome | name |
| NOME_DO_STATUS | STATUS_NAME |
| norte | north |
| nova | created |
| novo | newHash |
| novoTermo | newAddendum |
| nrAditivo | addendumNumber |
| nrAditivoOrigem | sourceAddendumNumber |
| nrDocMiro | miroDocNumber |
| nrDocMiro_linha | miroDocNumber_line |
| obs | notes |
| obsoleta | obsolete |
| OBSOLETAR | MARK_OBSOLETE |
| OBSOLETO | OBSOLETE |
| ordem | sequence |
| ordenados | sorted |
| origem | source |
| origemExtracao | extractionSource |
| ORIGEM_MOCK | MOCK_SOURCE |
| outra | other |
| outro | another |
| padrao | pattern |
| PADRAO_CODIGO | CODE_PATTERN |
| PADROES | PATTERNS |
| PALAVRA_DO_TIPO | TYPE_KEYWORD |
| Papeis | Roles |
| papeis | roles |
| Papel | Role |
| papel | role |
| PapelGuard | RoleGuard |
| para | to |
| paraExistente | toExisting |
| parcial | partial |
| parseDataOrigem | parseSourceDate |
| partes | parts |
| passos | steps |
| pctSlaAtingido | slaAchievedPct |
| pedido | request |
| PedidoDecisao | DecisionRequest |
| pendencia | pendingItem |
| pendencias | pendingItems |
| pendenciasGeradas | generatedPendingItems |
| PENDENTE | PENDING |
| pendente | pending |
| pendentes | pendingEvents |
| persistidas | persisted |
| persistir | persist |
| porChave | byKey |
| porId | byId |
| positivo | isPositive |
| postar | post |
| prazo | residualDays |
| prazoResidualDias | residualPeriodDays |
| PRAZO_DA_RESERVA_MS | CLAIM_TIMEOUT_MS |
| preco | price |
| PrecoLpu | LpuPrice |
| precoLpu | lpuPrice |
| precoPublico | publicPrice |
| precos | prices |
| precoVigente | currentPrice |
| primeira | first |
| PROCESSANDO | PROCESSING |
| processar | processClaim |
| processarPendentes | processPending |
| PROPORCIONAL | PROPORTIONAL |
| PRORROGACAO | EXTENSION |
| prorrogacao | extension |
| provisionarPapeis | provisionRoles |
| proximo | next |
| proximoStatus | nextStatus |
| publico | isPublic |
| Publico | Public |
| qtd | qty |
| qtdFaturada | invoicedQuantity |
| qtdMedida | measuredQuantity |
| reabrindo | reopening |
| REABRIR | REOPEN |
| reais | brl |
| regionais | regions |
| regional | region |
| registrar | register |
| registro | registry |
| RegistroDetectores | DetectorRegistry |
| regra | rule |
| regraArredondamento | roundingRule |
| regraDescontoSla | slaDiscountRule |
| REGRAS | RULES |
| regras | rules |
| RegrasCategoria | CategoryRules |
| regrasCom | rulesWith |
| REJEITADA | REJECTED |
| rejeitada | rejected |
| REJEITADO | REJECTED |
| REJEITAR | REJECT |
| relogio | timer |
| repete | isDuplicate |
| REPETIDO | DUPLICATE |
| repetir | shouldRetry |
| requisicao | httpRequest |
| RequisicaoAutenticada | AuthenticatedRequest |
| Reserva | Claim |
| reserva | claim |
| ReservaPerdida | ClaimLost |
| reservar | claimNext |
| resposta | response |
| resto | rest |
| resultado | result |
| ResultadoAuditoria | AuditResult |
| ResultadoClausula | ClauseResult |
| resultados | results |
| rodando | running |
| rodar | tick |
| rotulos | labels |
| saida | output |
| saidas | outputs |
| saldo | balance |
| saldoApos | balanceAfter |
| saldoContrato | contractBalance |
| SaldoModule | BalanceModule |
| SaldoService | BalanceService |
| SEGREDO | SECRET |
| segredo | secret |
| semClausula | noClauseReason |
| semearClausulas | seedClauses |
| semExp | withoutExp |
| semFatura | withoutInvoice |
| semJanela | openWindow |
| semSegredo | withoutSecret |
| SEM_CLAUSULA_ENCONTRADA | CLAUSE_NOT_FOUND |
| SEM_CLAUSULA_OPERACIONAL | OPERATIONAL_RULE_WITHOUT_CLAUSE |
| senha | password |
| senhaAntiga | oldPassword |
| Sentido | Direction |
| sentido | direction |
| servico | service |
| situacao | state |
| slaMetaPct | slaTargetPct |
| sobrepostos | overlapping |
| sobrescrita | overrides |
| soma | sum |
| somaEstornos | reversalsTotal |
| somaFaturas | invoicesTotal |
| StatusEvento | EventStatus |
| StatusExcecao | ExceptionStatus |
| StatusExtracao | ExtractionStatus |
| SUGERIDO | SUGGESTED |
| sugerido | suggested |
| sugeridos | suggestedCount |
| Sugestao | Suggestion |
| sugestao | suggestion |
| sugestaoDo | suggestionOf |
| sugestaoPublica | publicSuggestion |
| sugestoes | suggestions |
| SugestoesController | SuggestionsController |
| SugestoesService | SuggestionsService |
| sul | south |
| SUSPENSAO | SUSPENSION |
| suspensao | suspension |
| suspensaoNaData | isSuspendedOn |
| SUSPENSO | SUSPENDED |
| suspenso | suspended |
| tabela | table |
| tabelasDe | tablesOf |
| TABELAS_ORIGEM | SOURCE_TABLES |
| tamanho | size |
| TAMANHO_MINIMO_SENHA | MIN_PASSWORD_LENGTH |
| TbAnexosGed | SourceGedAttachment |
| tbAnexosGed | sourceGedAttachment |
| TbContratosMestre | SourceContract |
| tbContratosMestre | sourceContract |
| TbContratosMestreCreateInput | SourceContractCreateInput |
| TbFaturasSap | SourceSapInvoice |
| tbFaturasSap | sourceSapInvoice |
| TbItensLpuOrigem | SourceLpuItem |
| tbItensLpuOrigem | sourceLpuItem |
| TbMedicoesCampo | SourceFieldMeasurement |
| tbMedicoesCampo | sourceFieldMeasurement |
| tempos | endTimes |
| TEMPO_MAXIMO_MS | MAX_DURATION_MS |
| tentarDeNovo | retry |
| tentativas | attempts |
| termo | addendumDoc |
| teto | ceiling |
| tetoTotal | totalCeiling |
| TETO_FOLGADO | LOOSE_CEILING |
| texto | text |
| textoDoContrato | contractText |
| textoNormal | normalizedText |
| textoOuNulo | textOrNull |
| tipo | type |
| TipoClausula | ClauseType |
| TipoEvento | EventType |
| TipoMovimento | MovementType |
| TIPOS | EVENT_TYPES |
| TIPOS_MOVIMENTO | MOVEMENT_TYPES |
| TIPO_FORA_DO_TRECHO | TYPE_NOT_IN_EXCERPT |
| todas | all |
| todos | all |
| TOLERANCIA_RELOGIO_SEGUNDOS | CLOCK_TOLERANCE_SECONDS |
| tpDocumento | documentType |
| tpMovimento | movementType |
| trecho | excerpt |
| trechoLiteral | literalExcerpt |
| TRECHO_AUSENTE | EXCERPT_MISSING |
| TRECHO_CORTE | CUTOFF_EXCERPT |
| TRECHO_SUSPENSAO | SUSPENSION_EXCERPT |
| troca | replacement |
| truncado | truncated |
| UM_DIA_MS | ONE_DAY_MS |
| unica | single |
| unitario | unitPrice |
| urlDoPapel | roleUrl |
| Usuario | CurrentUser |
| usuario | user |
| UsuarioAutenticado | AuthenticatedUser |
| valido | valid |
| VALOR | AMOUNT |
| valor | amount |
| valorAssinado | signedAmount |
| valorCobrado | chargedAmount |
| valorDevido | dueAmount |
| valorDevidoArredondado | roundedDueAmount |
| valorDevidoExato | exactDueAmount |
| versao | version |
| vigencia | term |
| vigente | inForce |
| vigenteNaCompetencia | termAtServiceDate |
| vlAditivo1 | addendum1Amount |
| vlAditivo2 | addendum2Amount |
| vlSaldoCalculado | calculatedBalance |
| vlTetoInicial | initialCeiling |
| vlTotalMovimento | movementTotal |
| vlUnitario | unitPrice |
| vlUnitarioCobrado | chargedUnitPrice |
| voltarFatura | restoreInvoice |
| _dados | _data |
| _nome | _name |
| _omitido | _omitted |
| ctxContrato | contractCtx |
| ctxMovimento | movementCtx |
| nulo (detector de teste) | nullDetector |
| resolverRegras | resolveRules |
| statusEsperado | expectedStatus |
| ACTION_NAME (novo, verbo em português da mensagem de conflito) | ACTION_NAME |

Funções locais chamadas `data` (data em português) viram `date` ou `parseDate`; o `data` do Prisma não muda.

## Mensagens de log

Mensagens de log (`Logger`, `console.log`) passam para inglês. Mensagens de erro lançadas para o usuário (`NotFoundException`, `BadRequestException`, `ConflictException`, `Error` de validação) continuam em português. A mensagem `cdRegional não é aceito para auditor` passa a citar o parâmetro novo: `regionCode não é aceito para auditor`.
