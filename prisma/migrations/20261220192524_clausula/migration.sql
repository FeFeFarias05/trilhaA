-- CreateEnum
CREATE TYPE "auditoria"."TipoClausula" AS ENUM ('PRAZO', 'PRECO', 'SLA', 'TETO');

-- CreateTable
CREATE TABLE "auditoria"."clausula" (
    "id" SERIAL NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "tipo" "auditoria"."TipoClausula" NOT NULL,
    "nr_aditivo" TEXT,
    "texto" TEXT NOT NULL,
    "id_anexo" TEXT NOT NULL,

    CONSTRAINT "clausula_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "clausula_cd_contrato_tipo_idx" ON "auditoria"."clausula"("cd_contrato", "tipo");

-- AddForeignKey
ALTER TABLE "auditoria"."clausula" ADD CONSTRAINT "clausula_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."clausula" ADD CONSTRAINT "clausula_id_anexo_fkey" FOREIGN KEY ("id_anexo") REFERENCES "auditoria"."documento_ged"("id_anexo") ON DELETE RESTRICT ON UPDATE CASCADE;
