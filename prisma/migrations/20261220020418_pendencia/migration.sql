-- CreateEnum
CREATE TYPE "auditoria"."MotivoPendencia" AS ENUM ('SEM_PRECO_VIGENTE');

-- CreateTable
CREATE TABLE "auditoria"."pendencia" (
    "id" SERIAL NOT NULL,
    "cd_contrato" TEXT NOT NULL,
    "id_movimento" INTEGER NOT NULL,
    "motivo" "auditoria"."MotivoPendencia" NOT NULL,

    CONSTRAINT "pendencia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pendencia_id_movimento_motivo_key" ON "auditoria"."pendencia"("id_movimento", "motivo");

-- AddForeignKey
ALTER TABLE "auditoria"."pendencia" ADD CONSTRAINT "pendencia_cd_contrato_fkey" FOREIGN KEY ("cd_contrato") REFERENCES "auditoria"."contrato"("cd_contrato") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria"."pendencia" ADD CONSTRAINT "pendencia_id_movimento_fkey" FOREIGN KEY ("id_movimento") REFERENCES "auditoria"."movimento_fatura"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
