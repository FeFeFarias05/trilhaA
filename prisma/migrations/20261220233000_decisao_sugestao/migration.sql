-- CreateTable
CREATE TABLE "auditoria"."decisao_sugestao" (
    "id" SERIAL NOT NULL,
    "id_evento" INTEGER NOT NULL,
    "decisor" TEXT NOT NULL,
    "decisao" "auditoria"."DecisaoAuditor" NOT NULL,
    "motivo" "auditoria"."MotivoRejeicaoSugestao",
    "comentario" TEXT,
    "dt_decisao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "decisao_sugestao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "decisao_sugestao_id_evento_idx" ON "auditoria"."decisao_sugestao"("id_evento");

-- AddForeignKey
ALTER TABLE "auditoria"."decisao_sugestao" ADD CONSTRAINT "decisao_sugestao_id_evento_fkey" FOREIGN KEY ("id_evento") REFERENCES "auditoria"."evento_contratual"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE OR REPLACE FUNCTION "auditoria"."impedir_mudanca_de_decisao"() RETURNS trigger AS $$
BEGIN
  IF OLD."status" <> 'SUGERIDO' AND NOT (
    NEW."status" = 'SUGERIDO'
    AND NEW."decidido_por" IS NULL
    AND NEW."dt_decisao" IS NULL
    AND NEW."motivo_rejeicao" IS NULL
    AND NEW."comentario_decisao" IS NULL
  ) AND (
    NEW."status", NEW."decidido_por", NEW."dt_decisao", NEW."motivo_rejeicao", NEW."comentario_decisao"
  ) IS DISTINCT FROM (
    OLD."status", OLD."decidido_por", OLD."dt_decisao", OLD."motivo_rejeicao", OLD."comentario_decisao"
  ) THEN
    RAISE EXCEPTION 'decisão de evento contratual não pode ser alterada' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
