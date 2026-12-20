# Plano 003 — Validação de JWT na trilhaA

Status: rascunho, aguardando aprovação.

- `@nestjs/jwt` para validar. `src/auth/`: `JwtAuthGuard` global (decorator `@Publico()` para `/health`), `PapelGuard` com `@Papeis(...)`, tipo `UsuarioAutenticado { sub; papel; regional: string | null }` e função `escopoDaRegional(usuario, filtro?)`, a mesma regra do BFF (auditor: regional do token; gestor: filtro opcional).
- Variável `JWT_SECRET` validada em `src/config` (mínimo de 32); no `docker-compose.yml` e no `.env.example`.
- `ExcecoesController`: `@Papeis` por rota; `GET` usam `escopoDaRegional`; `POST` confere que o contrato é da regional do auditor (404 senão).
- Testes de controller existentes passam a enviar token de teste assinado com um segredo de teste; nenhuma asserção de negócio muda.
- README: como gerar um token de teste e a nova variável.
- Revisões `code-reviewer` e `security-privacy-reviewer` antes do merge.
