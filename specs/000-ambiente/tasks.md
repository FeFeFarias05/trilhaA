# Ambiente (trilhaA) — Tarefas

> Executar tarefa por tarefa, marcando as caixas. Plano em `plan.md`.

## Task 1: Esqueleto NestJS e rota de saúde

**Arquivos:**
- Criar: projeto NestJS (`package.json`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`), `src/main.ts`, `src/app.module.ts`, `src/prisma/prisma.service.ts`, `src/prisma/prisma.module.ts`, `src/health/health.controller.ts`, `prisma/schema.prisma`
- Testar: `src/health/health.controller.spec.ts`

**Interfaces:**
- Produz: `PrismaService extends PrismaClient` com `isReachable(): Promise<boolean>`; `HealthController` com `GET /health`.

- [ ] **Passo 1: Gerar o projeto** com `npx @nestjs/cli new` sem git, usando npm; ativar `strict: true` no `tsconfig.json`; `main.ts` com `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`); instalar `prisma@6` (dev) e `@prisma/client@6`.
- [ ] **Passo 2: Escrever os testes que falham** em `health.controller.spec.ts`:
  - `retorna status ok quando o banco responde`: `PrismaService.isReachable` mockado para `true`; esperar `{ status: 'ok' }`.
  - `lança ServiceUnavailableException quando o banco não responde`: mock `false`; esperar `ServiceUnavailableException`.
  - `não expõe detalhes do erro do banco`: mock lançando `Error('postgres://user:senha@db')`; esperar `ServiceUnavailableException` cuja mensagem não contenha `postgres://`.
- [ ] **Passo 3: Rodar** `npm test -- health` e confirmar que falha (classe inexistente).
- [ ] **Passo 4: Implementar** `PrismaService.isReachable()` com `SELECT 1` capturando qualquer erro e devolvendo `false`; `HealthController.check(): Promise<{ status: 'ok' }>` lançando `ServiceUnavailableException('database unavailable')` quando `isReachable` devolve `false` ou rejeita.
- [ ] **Passo 5: Rodar** `npm test -- health` e confirmar que passa.
- [ ] **Passo 6: Commit** `feat: add nestjs skeleton and health route`

## Task 2: Configuração validada e `.env.example`

**Arquivos:**
- Criar: `src/config/env.validation.ts`, `.env.example`
- Modificar: `src/app.module.ts`, `src/main.ts`
- Testar: `src/config/env.validation.spec.ts`

**Interfaces:**
- Produz: `validateEnv(config: Record<string, unknown>): EnvVars` com `EnvVars { DATABASE_URL: string; PORT: number; GEMINI_MODE: 'mock' | 'real'; GEMINI_API_KEY?: string; JWT_SECRET: string }`.

- [ ] **Passo 1: Escrever os testes que falham**:
  - `aplica PORT 3001 por padrão`
  - `aceita GEMINI_MODE mock sem chave`
  - `rejeita GEMINI_MODE inválido`
  - `rejeita GEMINI_MODE real sem GEMINI_API_KEY`
  - `rejeita DATABASE_URL ausente`
  - `rejeita JWT_SECRET ausente`
- [ ] **Passo 2: Rodar** `npm test -- env` e confirmar que falha.
- [ ] **Passo 3: Implementar** `validateEnv` com `class-validator` e `class-transformer`; ligá-la ao `ConfigModule.forRoot({ validate: validateEnv, isGlobal: true })`; `main.ts` lê `PORT` pelo `ConfigService`.
- [ ] **Passo 4: Rodar** `npm test` e confirmar que tudo passa.
- [ ] **Passo 5: Escrever `.env.example`** com `DATABASE_URL`, `PORT=3001`, `GEMINI_MODE=mock`, `GEMINI_API_KEY=`, `JWT_SECRET=` (valores de exemplo, sem segredos reais).
- [ ] **Passo 6: Commit** `feat: validate environment variables`

## Task 3: Docker, compose e README

**Arquivos:**
- Criar: `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `README.md`

- [ ] **Passo 1: Dockerfile** em dois estágios (build e runtime), imagem `node:22-alpine`, executando como usuário `node`, copiando `dist`, `prisma` e `node_modules` de produção, e gerando o cliente Prisma no build.
- [ ] **Passo 2: docker-compose.yml** com `db` (`postgres:16-alpine`, volume nomeado, healthcheck `pg_isready`) e `api` (build local, `env_file: .env`, `depends_on: db: condition: service_healthy`, porta `3001:3001`, comando `npx prisma migrate deploy && node dist/main`).
- [ ] **Passo 3: README.md** com: copiar `.env.example` para `.env`, `docker compose up --build`, `npm test`, `git config core.hooksPath .githooks`.
- [ ] **Passo 4: Commit** `chore: add dockerfile, compose and readme`

## Task 4: Verificação ponta a ponta

- [ ] **Passo 1:** `cp .env.example .env`, preencher `JWT_SECRET` e `DATABASE_URL` apontando para o serviço `db`; `docker compose up --build -d`.
- [ ] **Passo 2:** `curl -i localhost:3001/health`. Esperado: `200` com `{"status":"ok"}`.
- [ ] **Passo 3:** `docker compose stop db` e `curl -i localhost:3001/health`. Esperado: `503` sem texto de conexão no corpo; a API continua no ar.
- [ ] **Passo 4:** `GEMINI_MODE=real` sem chave no `.env`. Esperado: a API recusa subir com mensagem clara; restaurar `mock` depois.
- [ ] **Passo 5:** `npm test`. Esperado: tudo verde.
- [ ] **Passo 6:** rodar os agentes `code-reviewer` e `security-privacy-reviewer`; corrigir o que falhar; mesclar em `develop` com `--no-ff`.
