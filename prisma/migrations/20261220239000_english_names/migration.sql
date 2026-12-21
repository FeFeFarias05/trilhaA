DROP TRIGGER "decisao_de_evento_imutavel" ON "auditoria"."evento_contratual";
DROP FUNCTION "auditoria"."impedir_mudanca_de_decisao"();

ALTER SCHEMA "auditoria" RENAME TO "audit";

ALTER TYPE "audit"."TipoEvento" RENAME TO "EventType";
ALTER TYPE "audit"."EventType" RENAME VALUE 'ADITIVO_FINANCEIRO' TO 'FINANCIAL_ADDENDUM';
ALTER TYPE "audit"."EventType" RENAME VALUE 'PRORROGACAO' TO 'EXTENSION';
ALTER TYPE "audit"."EventType" RENAME VALUE 'SUSPENSAO' TO 'SUSPENSION';
ALTER TYPE "audit"."EventType" RENAME VALUE 'ENCERRAMENTO_ANTECIPADO' TO 'EARLY_TERMINATION';

ALTER TYPE "audit"."OrigemEvento" RENAME TO "EventSource";
ALTER TYPE "audit"."EventSource" RENAME VALUE 'ESTRUTURADA' TO 'STRUCTURED';
ALTER TYPE "audit"."EventSource" RENAME VALUE 'IA' TO 'AI';

ALTER TYPE "audit"."AcaoSugestao" RENAME TO "SuggestionAction";
ALTER TYPE "audit"."SuggestionAction" RENAME VALUE 'APROVAR' TO 'APPROVE';
ALTER TYPE "audit"."SuggestionAction" RENAME VALUE 'REJEITAR' TO 'REJECT';
ALTER TYPE "audit"."SuggestionAction" RENAME VALUE 'REABRIR' TO 'REOPEN';
ALTER TYPE "audit"."SuggestionAction" RENAME VALUE 'OBSOLETAR' TO 'MARK_OBSOLETE';

ALTER TYPE "audit"."StatusEvento" RENAME TO "EventStatus";
ALTER TYPE "audit"."EventStatus" RENAME VALUE 'SUGERIDO' TO 'SUGGESTED';
ALTER TYPE "audit"."EventStatus" RENAME VALUE 'APROVADO' TO 'APPROVED';
ALTER TYPE "audit"."EventStatus" RENAME VALUE 'REJEITADO' TO 'REJECTED';
ALTER TYPE "audit"."EventStatus" RENAME VALUE 'OBSOLETO' TO 'OBSOLETE';

ALTER TYPE "audit"."TipoMovimento" RENAME TO "MovementType";
ALTER TYPE "audit"."MovementType" RENAME VALUE 'FATURA' TO 'INVOICE';
ALTER TYPE "audit"."MovementType" RENAME VALUE 'ESTORNO' TO 'REVERSAL';

ALTER TYPE "audit"."CodigoExcecao" RENAME TO "ExceptionCode";

ALTER TYPE "audit"."Gravidade" RENAME TO "Severity";
ALTER TYPE "audit"."Severity" RENAME VALUE 'ALTA' TO 'HIGH';
ALTER TYPE "audit"."Severity" RENAME VALUE 'MEDIA' TO 'MEDIUM';
ALTER TYPE "audit"."Severity" RENAME VALUE 'BAIXA' TO 'LOW';

ALTER TYPE "audit"."Sentido" RENAME TO "Direction";
ALTER TYPE "audit"."Direction" RENAME VALUE 'A_MAIOR' TO 'ABOVE';
ALTER TYPE "audit"."Direction" RENAME VALUE 'A_MENOR' TO 'BELOW';

ALTER TYPE "audit"."StatusExcecao" RENAME TO "ExceptionStatus";
ALTER TYPE "audit"."ExceptionStatus" RENAME VALUE 'ABERTA' TO 'OPEN';
ALTER TYPE "audit"."ExceptionStatus" RENAME VALUE 'APROVADA' TO 'APPROVED';
ALTER TYPE "audit"."ExceptionStatus" RENAME VALUE 'REJEITADA' TO 'REJECTED';

ALTER TYPE "audit"."MotivoPendencia" RENAME TO "PendingItemReason";
ALTER TYPE "audit"."PendingItemReason" RENAME VALUE 'SEM_PRECO_VIGENTE' TO 'NO_PRICE_IN_FORCE';

ALTER TYPE "audit"."DecisaoAuditor" RENAME TO "AuditorDecision";
ALTER TYPE "audit"."AuditorDecision" RENAME VALUE 'APROVAR' TO 'APPROVE';
ALTER TYPE "audit"."AuditorDecision" RENAME VALUE 'REJEITAR' TO 'REJECT';
ALTER TYPE "audit"."AuditorDecision" RENAME VALUE 'REABRIR' TO 'REOPEN';

ALTER TYPE "audit"."MotivoRejeicao" RENAME TO "RejectionReason";
ALTER TYPE "audit"."RejectionReason" RENAME VALUE 'PRECO_NEGOCIADO_FORA_DA_LPU' TO 'PRICE_NEGOTIATED_OUTSIDE_LPU';
ALTER TYPE "audit"."RejectionReason" RENAME VALUE 'MEDICAO_CORRIGIDA_EM_CAMPO' TO 'MEASUREMENT_CORRECTED_IN_FIELD';
ALTER TYPE "audit"."RejectionReason" RENAME VALUE 'ADITIVO_NAO_REGISTRADO' TO 'ADDENDUM_NOT_RECORDED';
ALTER TYPE "audit"."RejectionReason" RENAME VALUE 'ERRO_DE_CADASTRO_NA_ORIGEM' TO 'SOURCE_RECORD_ERROR';
ALTER TYPE "audit"."RejectionReason" RENAME VALUE 'OUTRO' TO 'OTHER';

ALTER TYPE "audit"."TipoClausula" RENAME TO "ClauseType";
ALTER TYPE "audit"."ClauseType" RENAME VALUE 'PRAZO' TO 'TERM';
ALTER TYPE "audit"."ClauseType" RENAME VALUE 'PRECO' TO 'PRICE';
ALTER TYPE "audit"."ClauseType" RENAME VALUE 'TETO' TO 'CEILING';

ALTER TYPE "audit"."MotivoRejeicaoSugestao" RENAME TO "SuggestionRejectionReason";
ALTER TYPE "audit"."SuggestionRejectionReason" RENAME VALUE 'DATA_ERRADA' TO 'WRONG_DATE';
ALTER TYPE "audit"."SuggestionRejectionReason" RENAME VALUE 'TIPO_ERRADO' TO 'WRONG_TYPE';
ALTER TYPE "audit"."SuggestionRejectionReason" RENAME VALUE 'NAO_E_EVENTO' TO 'NOT_AN_EVENT';
ALTER TYPE "audit"."SuggestionRejectionReason" RENAME VALUE 'TRECHO_NAO_SUSTENTA' TO 'EXCERPT_DOES_NOT_SUPPORT';
ALTER TYPE "audit"."SuggestionRejectionReason" RENAME VALUE 'OUTRO' TO 'OTHER';

ALTER TYPE "audit"."StatusExtracao" RENAME TO "ExtractionStatus";
ALTER TYPE "audit"."ExtractionStatus" RENAME VALUE 'PENDENTE' TO 'PENDING';
ALTER TYPE "audit"."ExtractionStatus" RENAME VALUE 'PROCESSANDO' TO 'PROCESSING';
ALTER TYPE "audit"."ExtractionStatus" RENAME VALUE 'EXTRAIDO' TO 'EXTRACTED';
ALTER TYPE "audit"."ExtractionStatus" RENAME VALUE 'FALHOU' TO 'FAILED';

ALTER TABLE "audit"."categoria" RENAME TO "category";
ALTER TABLE "audit"."category" RENAME COLUMN "cd_categoria" TO "category_code";
ALTER TABLE "audit"."category" RENAME COLUMN "nm_categoria" TO "category_name";
ALTER TABLE "audit"."category" RENAME COLUMN "sla_meta_pct" TO "sla_target_pct";
ALTER TABLE "audit"."category" RENAME COLUMN "regra_desconto_sla" TO "sla_discount_rule";
ALTER TABLE "audit"."category" RENAME COLUMN "regra_arredondamento" TO "rounding_rule";
ALTER TABLE "audit"."category" RENAME COLUMN "prazo_residual_dias" TO "residual_period_days";
ALTER TABLE "audit"."category" RENAME CONSTRAINT "categoria_pkey" TO "category_pkey";

ALTER TABLE "audit"."contrato" RENAME TO "contract";
ALTER TABLE "audit"."contract" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."contract" RENAME COLUMN "cd_categoria" TO "category_code";
ALTER TABLE "audit"."contract" RENAME COLUMN "cd_regional" TO "region_code";
ALTER TABLE "audit"."contract" RENAME COLUMN "dt_inicio" TO "start_date";
ALTER TABLE "audit"."contract" RENAME COLUMN "dt_fim_original" TO "original_end_date";
ALTER TABLE "audit"."contract" RENAME COLUMN "vl_teto_inicial" TO "initial_ceiling";
ALTER TABLE "audit"."contract" RENAME CONSTRAINT "contrato_pkey" TO "contract_pkey";
ALTER TABLE "audit"."contract" RENAME CONSTRAINT "contrato_cd_categoria_fkey" TO "contract_category_code_fkey";

ALTER TABLE "audit"."documento_ged" RENAME TO "ged_document";
ALTER TABLE "audit"."ged_document" RENAME COLUMN "id_anexo" TO "attachment_id";
ALTER TABLE "audit"."ged_document" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."ged_document" RENAME COLUMN "tp_documento" TO "document_type";
ALTER TABLE "audit"."ged_document" RENAME COLUMN "nm_arquivo" TO "file_name";
ALTER TABLE "audit"."ged_document" RENAME COLUMN "dt_upload" TO "upload_date";
ALTER TABLE "audit"."ged_document" RENAME COLUMN "conteudo_texto" TO "text_content";
ALTER TABLE "audit"."ged_document" RENAME CONSTRAINT "documento_ged_pkey" TO "ged_document_pkey";
ALTER TABLE "audit"."ged_document" RENAME CONSTRAINT "documento_ged_cd_contrato_fkey" TO "ged_document_contract_code_fkey";

ALTER TABLE "audit"."extracao_documento" RENAME TO "document_extraction";
ALTER TABLE "audit"."document_extraction" RENAME COLUMN "id_anexo" TO "attachment_id";
ALTER TABLE "audit"."document_extraction" RENAME COLUMN "hash_texto" TO "text_hash";
ALTER TABLE "audit"."document_extraction" RENAME COLUMN "tentativas" TO "attempts";
ALTER TABLE "audit"."document_extraction" RENAME COLUMN "erro" TO "error";
ALTER TABLE "audit"."document_extraction" RENAME COLUMN "sugeridos" TO "suggested_count";
ALTER TABLE "audit"."document_extraction" RENAME COLUMN "descartes" TO "discards";
ALTER TABLE "audit"."document_extraction" RENAME COLUMN "modelo" TO "model";
ALTER TABLE "audit"."document_extraction" RENAME COLUMN "atualizado_em" TO "updated_at";
ALTER TABLE "audit"."document_extraction" RENAME CONSTRAINT "extracao_documento_pkey" TO "document_extraction_pkey";
ALTER TABLE "audit"."document_extraction" RENAME CONSTRAINT "extracao_documento_id_anexo_fkey" TO "document_extraction_attachment_id_fkey";
ALTER INDEX "audit"."extracao_documento_status_idx" RENAME TO "document_extraction_status_idx";

ALTER TABLE "audit"."evento_contratual" RENAME TO "contract_event";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "id_anexo" TO "attachment_id";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "tipo" TO "type";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "dt_inicio" TO "start_date";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "dt_fim" TO "end_date";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "valor" TO "amount";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "origem" TO "source";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "decidido_por" TO "decided_by";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "dt_decisao" TO "decided_at";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "motivo_rejeicao" TO "rejection_reason";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "comentario_decisao" TO "decision_comment";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "origem_extracao" TO "extraction_source";
ALTER TABLE "audit"."contract_event" RENAME COLUMN "trecho_literal" TO "literal_excerpt";
ALTER TABLE "audit"."contract_event" RENAME CONSTRAINT "evento_contratual_pkey" TO "contract_event_pkey";
ALTER TABLE "audit"."contract_event" RENAME CONSTRAINT "evento_contratual_cd_contrato_fkey" TO "contract_event_contract_code_fkey";
ALTER TABLE "audit"."contract_event" RENAME CONSTRAINT "evento_contratual_id_anexo_fkey" TO "contract_event_attachment_id_fkey";
ALTER TABLE "audit"."contract_event" RENAME CONSTRAINT "evento_contratual_comentario_tamanho" TO "contract_event_comment_length";
ALTER SEQUENCE "audit"."evento_contratual_id_seq" RENAME TO "contract_event_id_seq";

ALTER TABLE "audit"."preco_lpu" RENAME TO "lpu_price";
ALTER TABLE "audit"."lpu_price" RENAME COLUMN "id_seq" TO "seq_id";
ALTER TABLE "audit"."lpu_price" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."lpu_price" RENAME COLUMN "cd_item_servico" TO "service_item_code";
ALTER TABLE "audit"."lpu_price" RENAME COLUMN "vl_unitario" TO "unit_price";
ALTER TABLE "audit"."lpu_price" RENAME COLUMN "dt_inicio_vigencia" TO "term_start_date";
ALTER TABLE "audit"."lpu_price" RENAME COLUMN "dt_fim_vigencia" TO "term_end_date";
ALTER TABLE "audit"."lpu_price" RENAME COLUMN "nr_aditivo_origem" TO "source_addendum_number";
ALTER TABLE "audit"."lpu_price" RENAME CONSTRAINT "preco_lpu_pkey" TO "lpu_price_pkey";
ALTER TABLE "audit"."lpu_price" RENAME CONSTRAINT "preco_lpu_cd_contrato_fkey" TO "lpu_price_contract_code_fkey";

ALTER TABLE "audit"."medicao" RENAME TO "measurement";
ALTER TABLE "audit"."measurement" RENAME COLUMN "id_boletim" TO "measurement_id";
ALTER TABLE "audit"."measurement" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."measurement" RENAME COLUMN "cd_item_servico" TO "service_item_code";
ALTER TABLE "audit"."measurement" RENAME COLUMN "dt_execucao_servico" TO "service_date";
ALTER TABLE "audit"."measurement" RENAME COLUMN "dt_aprovacao_campo" TO "field_approval_date";
ALTER TABLE "audit"."measurement" RENAME COLUMN "qtd_medida" TO "measured_quantity";
ALTER TABLE "audit"."measurement" RENAME COLUMN "pct_sla_atingido" TO "sla_achieved_pct";
ALTER TABLE "audit"."measurement" RENAME CONSTRAINT "medicao_pkey" TO "measurement_pkey";
ALTER TABLE "audit"."measurement" RENAME CONSTRAINT "medicao_cd_contrato_fkey" TO "measurement_contract_code_fkey";

ALTER TABLE "audit"."movimento_fatura" RENAME TO "invoice_movement";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "nr_doc_miro" TO "miro_doc_number";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "linha" TO "line";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "id_boletim_ref" TO "measurement_ref_id";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "tp_movimento" TO "movement_type";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "dt_emissao_nf" TO "invoice_issue_date";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "qtd_faturada" TO "invoiced_quantity";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "vl_unitario_cobrado" TO "charged_unit_price";
ALTER TABLE "audit"."invoice_movement" RENAME COLUMN "vl_total_movimento" TO "movement_total";
ALTER TABLE "audit"."invoice_movement" RENAME CONSTRAINT "movimento_fatura_pkey" TO "invoice_movement_pkey";
ALTER TABLE "audit"."invoice_movement" RENAME CONSTRAINT "movimento_fatura_cd_contrato_fkey" TO "invoice_movement_contract_code_fkey";
ALTER TABLE "audit"."invoice_movement" RENAME CONSTRAINT "movimento_fatura_id_boletim_ref_fkey" TO "invoice_movement_measurement_ref_id_fkey";
ALTER INDEX "audit"."movimento_fatura_nr_doc_miro_linha_key" RENAME TO "invoice_movement_miro_doc_number_line_key";
ALTER SEQUENCE "audit"."movimento_fatura_id_seq" RENAME TO "invoice_movement_id_seq";

ALTER TABLE "audit"."saldo_contrato" RENAME TO "contract_balance";
ALTER TABLE "audit"."contract_balance" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."contract_balance" RENAME COLUMN "teto_total" TO "total_ceiling";
ALTER TABLE "audit"."contract_balance" RENAME COLUMN "consumido" TO "consumed";
ALTER TABLE "audit"."contract_balance" RENAME COLUMN "versao" TO "version";
ALTER TABLE "audit"."contract_balance" RENAME CONSTRAINT "saldo_contrato_pkey" TO "contract_balance_pkey";
ALTER TABLE "audit"."contract_balance" RENAME CONSTRAINT "saldo_contrato_cd_contrato_fkey" TO "contract_balance_contract_code_fkey";

ALTER TABLE "audit"."lancamento_saldo" RENAME TO "balance_entry";
ALTER TABLE "audit"."balance_entry" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."balance_entry" RENAME COLUMN "id_movimento" TO "movement_id";
ALTER TABLE "audit"."balance_entry" RENAME COLUMN "valor_assinado" TO "signed_amount";
ALTER TABLE "audit"."balance_entry" RENAME COLUMN "saldo_apos" TO "balance_after";
ALTER TABLE "audit"."balance_entry" RENAME COLUMN "ordem" TO "sequence";
ALTER TABLE "audit"."balance_entry" RENAME CONSTRAINT "lancamento_saldo_pkey" TO "balance_entry_pkey";
ALTER TABLE "audit"."balance_entry" RENAME CONSTRAINT "lancamento_saldo_cd_contrato_fkey" TO "balance_entry_contract_code_fkey";
ALTER TABLE "audit"."balance_entry" RENAME CONSTRAINT "lancamento_saldo_id_movimento_fkey" TO "balance_entry_movement_id_fkey";
ALTER INDEX "audit"."lancamento_saldo_id_movimento_key" RENAME TO "balance_entry_movement_id_key";
ALTER SEQUENCE "audit"."lancamento_saldo_id_seq" RENAME TO "balance_entry_id_seq";

ALTER TABLE "audit"."excecao" RENAME TO "exception";
ALTER TABLE "audit"."exception" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."exception" RENAME COLUMN "id_movimento" TO "movement_id";
ALTER TABLE "audit"."exception" RENAME COLUMN "codigo" TO "code";
ALTER TABLE "audit"."exception" RENAME COLUMN "gravidade" TO "severity";
ALTER TABLE "audit"."exception" RENAME COLUMN "sentido" TO "direction";
ALTER TABLE "audit"."exception" RENAME COLUMN "valor_cobrado" TO "charged_amount";
ALTER TABLE "audit"."exception" RENAME COLUMN "valor_devido" TO "due_amount";
ALTER TABLE "audit"."exception" RENAME COLUMN "diferenca" TO "difference";
ALTER TABLE "audit"."exception" RENAME COLUMN "obsoleta" TO "obsolete";
ALTER TABLE "audit"."exception" RENAME COLUMN "memoria_calculo" TO "calculation_memo";
ALTER TABLE "audit"."exception" RENAME CONSTRAINT "excecao_pkey" TO "exception_pkey";
ALTER TABLE "audit"."exception" RENAME CONSTRAINT "excecao_cd_contrato_fkey" TO "exception_contract_code_fkey";
ALTER TABLE "audit"."exception" RENAME CONSTRAINT "excecao_id_movimento_fkey" TO "exception_movement_id_fkey";
ALTER INDEX "audit"."excecao_id_movimento_codigo_key" RENAME TO "exception_movement_id_code_key";
ALTER SEQUENCE "audit"."excecao_id_seq" RENAME TO "exception_id_seq";

ALTER TABLE "audit"."pendencia" RENAME TO "pending_item";
ALTER TABLE "audit"."pending_item" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."pending_item" RENAME COLUMN "id_movimento" TO "movement_id";
ALTER TABLE "audit"."pending_item" RENAME COLUMN "motivo" TO "reason";
ALTER TABLE "audit"."pending_item" RENAME CONSTRAINT "pendencia_pkey" TO "pending_item_pkey";
ALTER TABLE "audit"."pending_item" RENAME CONSTRAINT "pendencia_cd_contrato_fkey" TO "pending_item_contract_code_fkey";
ALTER TABLE "audit"."pending_item" RENAME CONSTRAINT "pendencia_id_movimento_fkey" TO "pending_item_movement_id_fkey";
ALTER INDEX "audit"."pendencia_id_movimento_motivo_key" RENAME TO "pending_item_movement_id_reason_key";
ALTER SEQUENCE "audit"."pendencia_id_seq" RENAME TO "pending_item_id_seq";

ALTER TABLE "audit"."decisao_excecao" RENAME TO "exception_decision";
ALTER TABLE "audit"."exception_decision" RENAME COLUMN "id_excecao" TO "exception_id";
ALTER TABLE "audit"."exception_decision" RENAME COLUMN "decisor" TO "decider";
ALTER TABLE "audit"."exception_decision" RENAME COLUMN "decisao" TO "decision";
ALTER TABLE "audit"."exception_decision" RENAME COLUMN "motivo" TO "reason";
ALTER TABLE "audit"."exception_decision" RENAME COLUMN "comentario" TO "comment";
ALTER TABLE "audit"."exception_decision" RENAME COLUMN "dt_decisao" TO "decided_at";
ALTER TABLE "audit"."exception_decision" RENAME CONSTRAINT "decisao_excecao_pkey" TO "exception_decision_pkey";
ALTER TABLE "audit"."exception_decision" RENAME CONSTRAINT "decisao_excecao_id_excecao_fkey" TO "exception_decision_exception_id_fkey";
ALTER SEQUENCE "audit"."decisao_excecao_id_seq" RENAME TO "exception_decision_id_seq";

ALTER TABLE "audit"."decisao_sugestao" RENAME TO "suggestion_decision";
ALTER TABLE "audit"."suggestion_decision" RENAME COLUMN "id_evento" TO "event_id";
ALTER TABLE "audit"."suggestion_decision" RENAME COLUMN "decisor" TO "decider";
ALTER TABLE "audit"."suggestion_decision" RENAME COLUMN "decisao" TO "decision";
ALTER TABLE "audit"."suggestion_decision" RENAME COLUMN "motivo" TO "reason";
ALTER TABLE "audit"."suggestion_decision" RENAME COLUMN "comentario" TO "comment";
ALTER TABLE "audit"."suggestion_decision" RENAME COLUMN "dt_decisao" TO "decided_at";
ALTER TABLE "audit"."suggestion_decision" RENAME CONSTRAINT "decisao_sugestao_pkey" TO "suggestion_decision_pkey";
ALTER TABLE "audit"."suggestion_decision" RENAME CONSTRAINT "decisao_sugestao_id_evento_fkey" TO "suggestion_decision_event_id_fkey";
ALTER TABLE "audit"."suggestion_decision" RENAME CONSTRAINT "decisao_sugestao_comentario_tamanho" TO "suggestion_decision_comment_length";
ALTER INDEX "audit"."decisao_sugestao_id_evento_idx" RENAME TO "suggestion_decision_event_id_idx";
ALTER SEQUENCE "audit"."decisao_sugestao_id_seq" RENAME TO "suggestion_decision_id_seq";

ALTER TABLE "audit"."clausula" RENAME TO "clause";
ALTER TABLE "audit"."clause" RENAME COLUMN "cd_contrato" TO "contract_code";
ALTER TABLE "audit"."clause" RENAME COLUMN "tipo" TO "type";
ALTER TABLE "audit"."clause" RENAME COLUMN "nr_aditivo" TO "addendum_number";
ALTER TABLE "audit"."clause" RENAME COLUMN "texto" TO "text";
ALTER TABLE "audit"."clause" RENAME COLUMN "id_anexo" TO "attachment_id";
ALTER TABLE "audit"."clause" RENAME CONSTRAINT "clausula_pkey" TO "clause_pkey";
ALTER TABLE "audit"."clause" RENAME CONSTRAINT "clausula_cd_contrato_fkey" TO "clause_contract_code_fkey";
ALTER TABLE "audit"."clause" RENAME CONSTRAINT "clausula_id_anexo_fkey" TO "clause_attachment_id_fkey";
ALTER INDEX "audit"."clausula_cd_contrato_tipo_idx" RENAME TO "clause_contract_code_type_idx";
ALTER SEQUENCE "audit"."clausula_id_seq" RENAME TO "clause_id_seq";

ALTER TABLE "audit"."category" ALTER COLUMN "sla_discount_rule" SET DEFAULT 'PROPORTIONAL';
ALTER TABLE "audit"."category" ALTER COLUMN "rounding_rule" SET DEFAULT 'HALF_UP';
UPDATE "audit"."category" SET "sla_discount_rule" = 'PROPORTIONAL' WHERE "sla_discount_rule" = 'PROPORCIONAL';
UPDATE "audit"."category" SET "rounding_rule" = 'HALF_UP' WHERE "rounding_rule" = 'MEIO_PARA_CIMA';

UPDATE "audit"."document_extraction" SET "error" = CASE "error"
    WHEN 'INTERNO' THEN 'INTERNAL'
    WHEN 'DESCONHECIDO' THEN 'UNKNOWN'
    WHEN 'RESPOSTA_VAZIA' THEN 'EMPTY_RESPONSE'
    WHEN 'RESPOSTA_INVALIDA' THEN 'INVALID_RESPONSE'
    WHEN 'REDE' THEN 'NETWORK'
  END
WHERE "error" IN ('INTERNO', 'DESCONHECIDO', 'RESPOSTA_VAZIA', 'RESPOSTA_INVALIDA', 'REDE');

UPDATE "audit"."document_extraction" d SET "discards" = (
  SELECT COALESCE(jsonb_object_agg(COALESCE(k.en, e.key), e.value), '{}'::jsonb)
  FROM jsonb_each(d."discards") e
  LEFT JOIN (VALUES
    ('FORMATO', 'FORMAT'),
    ('DATAS_INVALIDAS', 'INVALID_DATES'),
    ('TRECHO_AUSENTE', 'EXCERPT_MISSING'),
    ('TIPO_FORA_DO_TRECHO', 'TYPE_NOT_IN_EXCERPT'),
    ('DADO_FORA_DO_TRECHO', 'DATA_NOT_IN_EXCERPT'),
    ('REPETIDO', 'DUPLICATE')
  ) k(pt, en) ON k.pt = e.key
)
WHERE jsonb_typeof(d."discards") = 'object';

UPDATE "audit"."exception" x SET "calculation_memo" = jsonb_build_object(
  'rule', x."calculation_memo"->'regra',
  'inputs', (
    SELECT COALESCE(jsonb_object_agg(
      COALESCE(k.en, e.key),
      CASE WHEN e.key = 'motivo' THEN COALESCE(to_jsonb(r.en), e.value) ELSE e.value END
    ), '{}'::jsonb)
    FROM jsonb_each(COALESCE(x."calculation_memo"->'entradas', '{}'::jsonb)) e
    LEFT JOIN (VALUES
      ('vlUnitarioCobrado', 'chargedUnitPrice'),
      ('precoVigente', 'currentPrice'),
      ('qtdMedida', 'measuredQuantity'),
      ('pctSlaAtingido', 'slaAchievedPct'),
      ('slaMetaPct', 'slaTargetPct'),
      ('valorDevidoExato', 'exactDueAmount'),
      ('valorDevidoArredondado', 'roundedDueAmount'),
      ('vlTotalMovimento', 'movementTotal'),
      ('qtdFaturada', 'invoicedQuantity'),
      ('idBoletimRef', 'measurementRefId'),
      ('nrDocMiro', 'miroDocNumber'),
      ('tetoTotal', 'totalCeiling'),
      ('saldoApos', 'balanceAfter'),
      ('ordem', 'sequence'),
      ('dtEmissaoNf', 'invoiceIssueDate'),
      ('cdContrato', 'contractCode'),
      ('somaFaturas', 'invoicesTotal'),
      ('somaEstornos', 'reversalsTotal'),
      ('motivo', 'reason'),
      ('dtExecucaoServico', 'serviceDate'),
      ('idBoletim', 'measurementId'),
      ('corte', 'cutoff'),
      ('prazoResidualDias', 'residualPeriodDays'),
      ('limiteResidual', 'residualLimit')
    ) k(pt, en) ON k.pt = e.key
    LEFT JOIN (VALUES
      ('ANTES_DO_INICIO', 'BEFORE_START'),
      ('APOS_FIM', 'AFTER_END'),
      ('SUSPENSO', 'SUSPENDED'),
      ('APOS_CORTE', 'AFTER_CUTOFF')
    ) r(pt, en) ON r.pt = e.value #>> '{}'
  ),
  'steps', x."calculation_memo"->'passos',
  'result', x."calculation_memo"->'resultado'
)
WHERE x."calculation_memo" ? 'regra';

CREATE FUNCTION "audit"."prevent_decision_change"() RETURNS trigger AS $$
DECLARE
  reopening boolean := OLD."status" IN ('APPROVED', 'REJECTED')
    AND NEW."status" = 'SUGGESTED'
    AND NEW."decided_by" IS NULL
    AND NEW."decided_at" IS NULL
    AND NEW."rejection_reason" IS NULL
    AND NEW."decision_comment" IS NULL;
BEGIN
  IF OLD."status" = 'SUGGESTED' THEN
    RETURN NEW;
  END IF;
  IF (
    NEW."contract_code", NEW."attachment_id", NEW."type", NEW."start_date", NEW."end_date", NEW."amount",
    NEW."source", NEW."extraction_source", NEW."literal_excerpt"
  ) IS DISTINCT FROM (
    OLD."contract_code", OLD."attachment_id", OLD."type", OLD."start_date", OLD."end_date", OLD."amount",
    OLD."source", OLD."extraction_source", OLD."literal_excerpt"
  ) OR (
    NOT reopening AND (
      NEW."status", NEW."decided_by", NEW."decided_at", NEW."rejection_reason", NEW."decision_comment"
    ) IS DISTINCT FROM (
      OLD."status", OLD."decided_by", OLD."decided_at", OLD."rejection_reason", OLD."decision_comment"
    )
  ) THEN
    RAISE EXCEPTION 'decisão de evento contratual não pode ser alterada' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "immutable_event_decision"
BEFORE UPDATE ON "audit"."contract_event"
FOR EACH ROW EXECUTE FUNCTION "audit"."prevent_decision_change"();
