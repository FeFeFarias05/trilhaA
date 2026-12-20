CREATE TYPE "auditoria"."AcaoSugestao" AS ENUM ('APROVAR', 'REJEITAR', 'REABRIR', 'OBSOLETAR');

ALTER TABLE "auditoria"."decisao_sugestao"
  ALTER COLUMN "decisao" TYPE "auditoria"."AcaoSugestao" USING "decisao"::text::"auditoria"."AcaoSugestao";
