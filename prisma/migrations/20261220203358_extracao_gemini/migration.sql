-- CreateEnum
CREATE TYPE "auditoria"."MotivoRejeicaoSugestao" AS ENUM ('DATA_ERRADA', 'TIPO_ERRADO', 'NAO_E_EVENTO', 'TRECHO_NAO_SUSTENTA', 'OUTRO');

-- CreateEnum
CREATE TYPE "auditoria"."StatusExtracao" AS ENUM ('PENDENTE', 'PROCESSANDO', 'EXTRAIDO', 'FALHOU');

-- AlterTable
ALTER TABLE "auditoria"."evento_contratual" RENAME COLUMN "aprovado_por" TO "decidido_por";

ALTER TABLE "auditoria"."evento_contratual" ADD COLUMN     "comentario_decisao" TEXT,
ADD COLUMN     "dt_decisao" TIMESTAMP(3),
ADD COLUMN     "motivo_rejeicao" "auditoria"."MotivoRejeicaoSugestao",
ADD COLUMN     "origem_extracao" TEXT;

-- CreateTable
CREATE TABLE "auditoria"."extracao_documento" (
    "id_anexo" TEXT NOT NULL,
    "hash_texto" TEXT NOT NULL,
    "status" "auditoria"."StatusExtracao" NOT NULL,
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "erro" TEXT,
    "sugeridos" INTEGER NOT NULL DEFAULT 0,
    "descartes" JSONB NOT NULL DEFAULT '{}',
    "modelo" TEXT,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "extracao_documento_pkey" PRIMARY KEY ("id_anexo")
);

-- CreateIndex
CREATE INDEX "extracao_documento_status_idx" ON "auditoria"."extracao_documento"("status");

-- AddForeignKey
ALTER TABLE "auditoria"."extracao_documento" ADD CONSTRAINT "extracao_documento_id_anexo_fkey" FOREIGN KEY ("id_anexo") REFERENCES "auditoria"."documento_ged"("id_anexo") ON DELETE RESTRICT ON UPDATE CASCADE;
