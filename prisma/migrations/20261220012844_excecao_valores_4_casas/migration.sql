/*
  Warnings:

  - You are about to alter the column `valor_cobrado` on the `excecao` table. The data in that column could be lost. The data in that column will be cast from `Decimal(18,2)` to `Decimal(18,4)`.
  - You are about to alter the column `valor_devido` on the `excecao` table. The data in that column could be lost. The data in that column will be cast from `Decimal(18,2)` to `Decimal(18,4)`.
  - You are about to alter the column `diferenca` on the `excecao` table. The data in that column could be lost. The data in that column will be cast from `Decimal(18,2)` to `Decimal(18,4)`.

*/
-- AlterTable
ALTER TABLE "auditoria"."excecao" ALTER COLUMN "valor_cobrado" SET DATA TYPE DECIMAL(18,4),
ALTER COLUMN "valor_devido" SET DATA TYPE DECIMAL(18,4),
ALTER COLUMN "diferenca" SET DATA TYPE DECIMAL(18,4);
