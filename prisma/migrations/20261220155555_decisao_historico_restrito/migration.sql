-- DropForeignKey
ALTER TABLE "auditoria"."decisao_excecao" DROP CONSTRAINT "decisao_excecao_id_excecao_fkey";

-- AddForeignKey
ALTER TABLE "auditoria"."decisao_excecao" ADD CONSTRAINT "decisao_excecao_id_excecao_fkey" FOREIGN KEY ("id_excecao") REFERENCES "auditoria"."excecao"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'trilha_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON "auditoria"."decisao_excecao" FROM trilha_app;
  END IF;
END
$$;
