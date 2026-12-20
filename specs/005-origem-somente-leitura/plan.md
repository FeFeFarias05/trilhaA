# Plano 005

Status: aprovado.

- Script SQL idempotente de provisionamento (criar o papel se não existir com a senha vinda da variável, `GRANT USAGE` nos dois esquemas, `GRANT SELECT` nas tabelas de `origem`, DML nas tabelas de `auditoria`, `GRANT USAGE, SELECT` nas sequências, `REVOKE` de qualquer permissão de criação e de escrita na origem, `ALTER DEFAULT PRIVILEGES` para tabelas novas de `auditoria`), executado no CMD do container pelo administrador depois de `prisma migrate deploy` e antes do seed.
- `DATABASE_URL_ADMIN` para `migrate deploy`, provisionamento e seed; `DATABASE_URL` (papel da aplicação) para `node dist/main`. O `schema.prisma` mantém `url = env("DATABASE_URL")` para o runtime e a migração usa a variável de administrador via `--url`/ambiente do comando.
- Os testes de integração existentes (que limpam as tabelas, inclusive a origem) passam a usar o administrador; o novo teste usa o papel da aplicação.
- docker-compose.yml e `.env.example`: `APP_DB_PASSWORD` (obrigatória, placeholder inválido de propósito), `DATABASE_URL_ADMIN`; README (pt-BR) explica os dois papéis.
- Revisões `code-reviewer` e `security-privacy-reviewer` antes do merge.
