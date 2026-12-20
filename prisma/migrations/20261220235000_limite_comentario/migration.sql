ALTER TABLE "auditoria"."decisao_sugestao" ADD CONSTRAINT "decisao_sugestao_comentario_tamanho" CHECK (char_length("comentario") <= 500);
ALTER TABLE "auditoria"."evento_contratual" ADD CONSTRAINT "evento_contratual_comentario_tamanho" CHECK (char_length("comentario_decisao") <= 500);
