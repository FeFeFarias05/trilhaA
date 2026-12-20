# Plano 007

Status: aprovado.

- Prisma: `REABRIR` em `DecisaoAuditor`; enum `MotivoRejeicao`; em `decisao_excecao`, `motivo` vira `MotivoRejeicao?` e entra `comentario String?`; em `excecao`, `obsoleta Boolean @default(false)`. Uma migração.
- A chave de `decisao_excecao` para `excecao` passa a `ON UPDATE RESTRICT`, para nenhum `UPDATE` em `excecao` alterar o histórico por cascata.
- A migração repete o `REVOKE` (se o papel existir), para valer mesmo antes de rodar `db:papeis`.
- `provisionarPapeis`: depois dos grants do esquema `auditoria`, `REVOKE UPDATE, DELETE ON auditoria.decisao_excecao FROM trilha_app`.
- `DecisoesService` em `src/decisoes`: `decidir` e `historico`. `decidir` roda numa transação com o mesmo `pg_advisory_xact_lock` por contrato da auditoria, lê a exceção com a regional, valida a transição contra o status atual e `statusEsperado`, faz `updateMany` condicionado ao status e grava a decisão.
- Regras de transição numa função pura (`transicao.ts`) com teste unitário.
- `DecidirDto` com `class-validator` e validação cruzada (motivo e comentário por ação) na função pura, devolvendo 400.
- `ExcecoesController`: `POST /excecoes/:id/decisoes` (AUDITOR) e `GET /excecoes/:id/decisoes` (AUDITOR, GESTOR); `obsoleta` na listagem.
- `AuditoriaService.persistir`: exceção `ABERTA` não detectada é apagada só se não tiver decisões; com decisões, `obsoleta = true`; detectada de novo, `obsoleta = false`.
- Testes: unitário da transição, controller com mocks, integração do serviço (transições, 404 de outra regional, 409, paralelo, reauditoria) e do papel de banco.
- README: rotas novas e tabela de erros.
