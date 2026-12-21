CREATE FUNCTION "auditoria"."impedir_mudanca_de_decisao"() RETURNS trigger AS $$
BEGIN
  IF OLD."status" <> 'SUGERIDO' AND (
    NEW."status", NEW."decidido_por", NEW."dt_decisao", NEW."motivo_rejeicao", NEW."comentario_decisao"
  ) IS DISTINCT FROM (
    OLD."status", OLD."decidido_por", OLD."dt_decisao", OLD."motivo_rejeicao", OLD."comentario_decisao"
  ) THEN
    RAISE EXCEPTION 'decisão de evento contratual não pode ser alterada' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "decisao_de_evento_imutavel"
BEFORE UPDATE ON "auditoria"."evento_contratual"
FOR EACH ROW EXECUTE FUNCTION "auditoria"."impedir_mudanca_de_decisao"();
