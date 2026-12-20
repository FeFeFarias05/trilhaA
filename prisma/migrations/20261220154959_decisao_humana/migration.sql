/*
  Warnings:

  - The `motivo` column on the `decisao_excecao` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- CreateEnum
CREATE TYPE "auditoria"."MotivoRejeicao" AS ENUM ('PRECO_NEGOCIADO_FORA_DA_LPU', 'MEDICAO_CORRIGIDA_EM_CAMPO', 'ADITIVO_NAO_REGISTRADO', 'ERRO_DE_CADASTRO_NA_ORIGEM', 'OUTRO');

-- AlterEnum
ALTER TYPE "auditoria"."DecisaoAuditor" ADD VALUE 'REABRIR';

-- AlterTable
ALTER TABLE "auditoria"."decisao_excecao" ADD COLUMN     "comentario" TEXT,
DROP COLUMN "motivo",
ADD COLUMN     "motivo" "auditoria"."MotivoRejeicao";

-- AlterTable
ALTER TABLE "auditoria"."excecao" ADD COLUMN     "obsoleta" BOOLEAN NOT NULL DEFAULT false;
