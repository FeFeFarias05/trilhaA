CREATE OR REPLACE FUNCTION "auditoria"."impedir_mudanca_de_decisao"() RETURNS trigger AS $$
DECLARE
  reabrindo boolean := OLD."status" IN ('APROVADO', 'REJEITADO')
    AND NEW."status" = 'SUGERIDO'
    AND NEW."decidido_por" IS NULL
    AND NEW."dt_decisao" IS NULL
    AND NEW."motivo_rejeicao" IS NULL
    AND NEW."comentario_decisao" IS NULL;
BEGIN
  IF OLD."status" = 'SUGERIDO' THEN
    RETURN NEW;
  END IF;
  IF (
    NEW."cd_contrato", NEW."id_anexo", NEW."tipo", NEW."dt_inicio", NEW."dt_fim", NEW."valor",
    NEW."origem", NEW."origem_extracao", NEW."trecho_literal"
  ) IS DISTINCT FROM (
    OLD."cd_contrato", OLD."id_anexo", OLD."tipo", OLD."dt_inicio", OLD."dt_fim", OLD."valor",
    OLD."origem", OLD."origem_extracao", OLD."trecho_literal"
  ) OR (
    NOT reabrindo AND (
      NEW."status", NEW."decidido_por", NEW."dt_decisao", NEW."motivo_rejeicao", NEW."comentario_decisao"
    ) IS DISTINCT FROM (
      OLD."status", OLD."decidido_por", OLD."dt_decisao", OLD."motivo_rejeicao", OLD."comentario_decisao"
    )
  ) THEN
    RAISE EXCEPTION 'decisão de evento contratual não pode ser alterada' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
