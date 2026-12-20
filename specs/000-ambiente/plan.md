# Ambiente (trilhaA) — Plano

**Objetivo:** `docker compose up` sobe API NestJS e PostgreSQL, `GET /health` responde e `npm test` passa.

**Arquitetura:** API NestJS com um `PrismaService` injetável. O `HealthController` usa o `PrismaService` para um `SELECT 1`. A configuração vem de variáveis de ambiente validadas na subida, e a API falha cedo com mensagem clara se algo estiver errado. O compose espera o banco ficar saudável antes de iniciar a API e roda `prisma migrate deploy` na partida.

**Stack:** Node 22 LTS, npm, NestJS, TypeScript estrito, Prisma 6.x (fixar a versão major 6), PostgreSQL 16, Jest, Docker Compose.

**Spec:** `specs/000-ambiente/spec.md`

## Restrições globais

- Node 22 LTS; gerenciador npm.
- API na porta 3001.
- TypeScript estrito, sem `any`.
- Sem comentários no código.
- Commits `tipo: descrição`, sem co-author nem menção a IA.
- `.env` nunca versionado; só `.env.example`.
- Trabalho na branch `feature/000-ambiente` (gitflow), mesclada em `develop` com `--no-ff` só depois da revisão.

## Estrutura de arquivos

- `package.json`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`: projeto NestJS.
- `src/main.ts`: bootstrap com `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`) e porta da configuração.
- `src/app.module.ts`: importa `ConfigModule`, `PrismaModule`, `HealthModule`.
- `src/config/env.validation.ts`: valida as variáveis de ambiente.
- `src/prisma/prisma.service.ts`, `src/prisma/prisma.module.ts`: cliente Prisma.
- `src/health/health.controller.ts`: rota de saúde.
- `prisma/schema.prisma`: `datasource` e `generator`, sem modelos nesta spec.
- `src/**/*.spec.ts`: testes unitários ao lado do código.
- `Dockerfile`, `docker-compose.yml`, `.env.example`, `.dockerignore`, `README.md`.

## Foco da revisão

Entradas e condições que a spec não testa por si e que mais provavelmente quebram:

1. Banco indisponível quando a API sobe: o compose deve esperar o healthcheck, sem a API entrar em loop de reinício.
2. Banco cai com a API no ar: `/health` responde 503, a API não derruba o processo.
3. `GEMINI_MODE=real` sem `GEMINI_API_KEY`: a API recusa subir, com mensagem clara.
4. `GEMINI_MODE` com valor inválido (por exemplo `fake`): a API recusa subir.
5. Resposta do `/health` com banco fora do ar não vaza mensagem de erro do banco nem a string de conexão.
