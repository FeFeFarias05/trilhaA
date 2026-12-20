INSERT INTO "auditoria"."decisao_sugestao" ("id_evento", "decisor", "decisao", "motivo", "comentario", "dt_decisao")
SELECT e."id",
       COALESCE(e."decidido_por", 'sem registro'),
       CASE e."status" WHEN 'APROVADO' THEN 'APROVAR'::"auditoria"."DecisaoAuditor" ELSE 'REJEITAR'::"auditoria"."DecisaoAuditor" END,
       e."motivo_rejeicao",
       e."comentario_decisao",
       COALESCE(e."dt_decisao", CURRENT_TIMESTAMP)
FROM "auditoria"."evento_contratual" e
WHERE e."origem" = 'IA'
  AND e."status" IN ('APROVADO', 'REJEITADO')
  AND NOT EXISTS (SELECT 1 FROM "auditoria"."decisao_sugestao" d WHERE d."id_evento" = e."id");
