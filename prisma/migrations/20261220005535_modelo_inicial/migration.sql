-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "auditoria";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "origem";

-- CreateEnum
CREATE TYPE "auditoria"."TipoEvento" AS ENUM ('ADITIVO_FINANCEIRO', 'PRORROGACAO', 'SUSPENSAO', 'ENCERRAMENTO_ANTECIPADO');

-- CreateEnum
CREATE TYPE "auditoria"."OrigemEvento" AS ENUM ('ESTRUTURADA', 'IA');

-- CreateEnum
CREATE TYPE "auditoria"."StatusEvento" AS ENUM ('SUGERIDO', 'APROVADO', 'REJEITADO');

-- CreateEnum
CREATE TYPE "auditoria"."TipoMovimento" AS ENUM ('FATURA', 'ESTORNO');

-- CreateEnum
CREATE TYPE "auditoria"."CodigoExcecao" AS ENUM ('E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8');

-- CreateEnum
CREATE TYPE "auditoria"."Gravidade" AS ENUM ('ALTA', 'MEDIA', 'BAIXA');

-- CreateEnum
CREATE TYPE "auditoria"."Sentido" AS ENUM ('A_MAIOR', 'A_MENOR');

-- CreateEnum
CREATE TYPE "auditoria"."StatusExcecao" AS ENUM ('ABERTA', 'APROVADA', 'REJEITADA');

-- CreateEnum
CREATE TYPE "auditoria"."DecisaoAuditor" AS ENUM ('APROVAR', 'REJEITAR');

-- CreateTable
CREATE TABLE "auditoria"."categoria" (
    "cd_categoria" TEXT NOT NULL,
    "nm_categoria" TEXT NOT NULL,
    "sla_meta_pct" DECIMAL(5,2) NOT NULL DEFAULT 98,
    "regra_desconto_sla" TEXT NOT NULL DEFAULT 'PROPORCIONAL',
    "regra_arredondamento" TEXT NOT NULL DEFAULT 'MEIO_PARA_CIMA',
    "prazo_residual_dias" INTEGER NOT NULL DEFAULT 90,

    CONSTRAINT "categoria_pkey" PRIMARY KEY ("cd_categoria")
);

-- CreateTable
CREATE TABLE "auditoria"."contrato" (
    "cd_contrato" TEXT NOT NULL,
    "cd_categoria" TEXT NOT NULL,
    "cd_regional" TEXT NOT NULL,
    "dt_inicio" DATE NOT NULL,
    "dt_fim_original" DATE NOT NULL,
    "vl_teto_inicial" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "contrato_pkey" PRIMARY KEY ("cd_contrato")
);

-- CreateTable
CREATE TABLE "auditoria"."documento_ged" (
    "id_anexo" TEXT NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "tp_documento" TEXT NOT NULL,
    "nm_arquivo" TEXT NOT NULL,
    "dt_upload" DATE NOT NULL,
    "conteudo_texto" TEXT,

    CONSTRAINT "documento_ged_pkey" PRIMARY KEY ("id_anexo")
);

-- CreateTable
CREATE TABLE "auditoria"."evento_contratual" (
    "id" SERIAL NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "id_anexo" TEXT,
    "tipo" "auditoria"."TipoEvento" NOT NULL,
    "dt_inicio" DATE,
    "dt_fim" DATE,
    "valor" DECIMAL(18,2),
    "origem" "auditoria"."OrigemEvento" NOT NULL,
    "status" "auditoria"."StatusEvento" NOT NULL,
    "aprovado_por" TEXT,
    "trecho_literal" TEXT,

    CONSTRAINT "evento_contratual_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria"."preco_lpu" (
    "id_seq" INTEGER NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "cd_item_servico" TEXT NOT NULL,
    "vl_unitario" DECIMAL(18,4) NOT NULL,
    "dt_inicio_vigencia" DATE NOT NULL,
    "dt_fim_vigencia" DATE,
    "nr_aditivo_origem" TEXT,

    CONSTRAINT "preco_lpu_pkey" PRIMARY KEY ("id_seq")
);

-- CreateTable
CREATE TABLE "auditoria"."medicao" (
    "id_boletim" TEXT NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "cd_item_servico" TEXT NOT NULL,
    "dt_execucao_servico" DATE NOT NULL,
    "dt_aprovacao_campo" DATE NOT NULL,
    "qtd_medida" DECIMAL(18,4) NOT NULL,
    "pct_sla_atingido" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "medicao_pkey" PRIMARY KEY ("id_boletim")
);

-- CreateTable
CREATE TABLE "auditoria"."movimento_fatura" (
    "id" SERIAL NOT NULL,
    "nr_doc_miro" TEXT NOT NULL,
    "linha" INTEGER NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "id_boletim_ref" TEXT,
    "tp_movimento" "auditoria"."TipoMovimento" NOT NULL,
    "dt_emissao_nf" DATE NOT NULL,
    "qtd_faturada" DECIMAL(18,4) NOT NULL,
    "vl_unitario_cobrado" DECIMAL(18,4) NOT NULL,
    "vl_total_movimento" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "movimento_fatura_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria"."saldo_contrato" (
    "cd_contrato" TEXT NOT NULL,
    "teto_total" DECIMAL(18,2) NOT NULL,
    "consumido" DECIMAL(18,2) NOT NULL,
    "versao" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "saldo_contrato_pkey" PRIMARY KEY ("cd_contrato")
);

-- CreateTable
CREATE TABLE "auditoria"."lancamento_saldo" (
    "id" SERIAL NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "id_movimento" INTEGER NOT NULL,
    "valor_assinado" DECIMAL(18,2) NOT NULL,
    "saldo_apos" DECIMAL(18,2) NOT NULL,
    "ordem" INTEGER NOT NULL,

    CONSTRAINT "lancamento_saldo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria"."excecao" (
    "id" SERIAL NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "id_movimento" INTEGER NOT NULL,
    "codigo" "auditoria"."CodigoExcecao" NOT NULL,
    "gravidade" "auditoria"."Gravidade" NOT NULL,
    "sentido" "auditoria"."Sentido",
    "valor_cobrado" DECIMAL(18,2),
    "valor_devido" DECIMAL(18,2),
    "diferenca" DECIMAL(18,2),
    "status" "auditoria"."StatusExcecao" NOT NULL DEFAULT 'ABERTA',
    "memoria_calculo" JSONB NOT NULL,

    CONSTRAINT "excecao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria"."decisao_excecao" (
    "id" SERIAL NOT NULL,
    "id_excecao" INTEGER NOT NULL,
    "decisor" TEXT NOT NULL,
    "decisao" "auditoria"."DecisaoAuditor" NOT NULL,
    "motivo" TEXT NOT NULL,
    "dt_decisao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "decisao_excecao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "origem"."tb_contratos_mestre" (
    "cd_contrato" TEXT NOT NULL,
    "cd_categoria" TEXT NOT NULL,
    "cd_regional" TEXT NOT NULL,
    "dt_inicio_orig" TEXT NOT NULL,
    "dt_fim_orig" TEXT NOT NULL,
    "dt_prorrogacao_fim" TEXT,
    "vl_teto_inicial" DECIMAL(18,2) NOT NULL,
    "vl_aditivo_1" DECIMAL(18,2),
    "vl_aditivo_2" DECIMAL(18,2),
    "vl_saldo_calculado" DECIMAL(18,2),
    "ds_obs_juridica" TEXT,

    CONSTRAINT "tb_contratos_mestre_pkey" PRIMARY KEY ("cd_contrato")
);

-- CreateTable
CREATE TABLE "origem"."tb_itens_lpu_origem" (
    "id_seq" INTEGER NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "cd_item_servico" TEXT NOT NULL,
    "vl_unitario" DECIMAL(18,4) NOT NULL,
    "dt_inicio_vigencia" TEXT NOT NULL,
    "dt_fim_vigencia" TEXT,
    "nr_aditivo_origem" TEXT,

    CONSTRAINT "tb_itens_lpu_origem_pkey" PRIMARY KEY ("id_seq")
);

-- CreateTable
CREATE TABLE "origem"."tb_medicoes_campo" (
    "id_boletim" TEXT NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "cd_item_servico" TEXT NOT NULL,
    "dt_execucao_servico" TEXT NOT NULL,
    "dt_aprovacao_campo" TEXT NOT NULL,
    "qtd_medida" DECIMAL(18,4) NOT NULL,
    "pct_sla_atingido" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "tb_medicoes_campo_pkey" PRIMARY KEY ("id_boletim")
);

-- CreateTable
CREATE TABLE "origem"."tb_faturas_sap" (
    "id" SERIAL NOT NULL,
    "nr_doc_miro" TEXT NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "id_boletim_ref" TEXT,
    "tp_movimento" TEXT NOT NULL,
    "dt_emissao_nf" TEXT NOT NULL,
    "qtd_faturada" DECIMAL(18,4) NOT NULL,
    "vl_unitario_cobrado" DECIMAL(18,4) NOT NULL,
    "vl_total_movimento" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "tb_faturas_sap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "origem"."tb_anexos_ged" (
    "id_anexo" TEXT NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "tp_documento" TEXT NOT NULL,
    "nm_arquivo" TEXT NOT NULL,
    "dt_upload" TEXT NOT NULL,
    "conteudo_extraido_txt" TEXT,

    CONSTRAINT "tb_anexos_ged_pkey" PRIMARY KEY ("id_anexo")
);

-- CreateIndex
CREATE UNIQUE INDEX "movimento_fatura_nr_doc_miro_linha_key" ON "auditoria"."movimento_fatura"("nr_doc_miro", "linha");

-- CreateIndex
CREATE UNIQUE INDEX "lancamento_saldo_id_movimento_key" ON "auditoria"."lancamento_saldo"("id_movimento");

-- CreateIndex
CREATE UNIQUE INDEX "excecao_id_movimento_codigo_key" ON "auditoria"."excecao"("id_movimento", "codigo");

-- AddForeignKey
ALTER TABLE "auditoria"."contrato" ADD CONSTRAINT "contrato_cd_categoria_fkey" FOREIGN KEY ("cd_categoria") REFERENCES "auditoria"."categoria"("cd_categoria") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."documento_ged" ADD CONSTRAINT "documento_ged_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."evento_contratual" ADD CONSTRAINT "evento_contratual_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."evento_contratual" ADD CONSTRAINT "evento_contratual_id_anexo_fkey" FOREIGN KEY ("id_anexo") REFERENCES "auditoria"."documento_ged"("id_anexo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."preco_lpu" ADD CONSTRAINT "preco_lpu_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."medicao" ADD CONSTRAINT "medicao_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."movimento_fatura" ADD CONSTRAINT "movimento_fatura_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."movimento_fatura" ADD CONSTRAINT "movimento_fatura_id_boletim_ref_fkey" FOREIGN KEY ("id_boletim_ref") REFERENCES "auditoria"."medicao"("id_boletim") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."saldo_contrato" ADD CONSTRAINT "saldo_contrato_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."lancamento_saldo" ADD CONSTRAINT "lancamento_saldo_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."lancamento_saldo" ADD CONSTRAINT "lancamento_saldo_id_movimento_fkey" FOREIGN KEY ("id_movimento") REFERENCES "auditoria"."movimento_fatura"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."excecao" ADD CONSTRAINT "excecao_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."excecao" ADD CONSTRAINT "excecao_id_movimento_fkey" FOREIGN KEY ("id_movimento") REFERENCES "auditoria"."movimento_fatura"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."decisao_excecao" ADD CONSTRAINT "decisao_excecao_id_excecao_fkey" FOREIGN KEY ("id_excecao") REFERENCES "auditoria"."excecao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
