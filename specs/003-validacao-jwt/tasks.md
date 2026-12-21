# Tarefas 003

## Task 1: Guards de JWT, papel e regional

**Files:**
- Create: `src/auth/` (guard, papel guard, decorators, tipo, `escopoDaRegional`), testes
- Modify: `src/app.module.ts`, `src/config/`, `src/main.ts` se necessário, `src/excecoes/excecoes.controller.ts` e specs do controller, `src/health/`, `docker-compose.yml`, `.env.example`, `README.md`

**Interfaces:**
- Produces: `UsuarioAutenticado`, `JwtAuthGuard`, `PapelGuard`, `@Papeis(...)`, `@Publico()`, `escopoDaRegional(usuario, filtro?: string): string | undefined`.

- [x] **Step 1: Testes.** `/health` sem token responde 200; qualquer outra rota sem token, com token adulterado ou vencido responde 401; auditor Sul recebe só contratos da Sul em `GET /excecoes` e `GET /pendencias`; auditor Sul com `cdRegional` na URL recebe 400; gestor recebe todas e filtra por `cdRegional`; `POST /auditoria/:cd` de contrato de outra regional dá 404 para o auditor e 403 para o gestor; `escopoDaRegional` unitário; `JWT_SECRET` curto impede a subida; claims inválidos (papel desconhecido, auditor sem regional) dão 401.
- [x] **Step 2: Ver falhar.** `npm test` e `npm run test:int`.
- [x] **Step 3: Implementar.** Ajustar os testes de controller existentes só para enviar o token, sem mudar asserções de negócio.
- [x] **Step 4: Verificar.** `npx prisma validate`, `npx tsc --noEmit`, `npm test`, `npm run test:int`; no Docker do zero, com um token de teste, as rotas respondem 401 sem token, e com token de auditor Sul a lista tem só exceções da Sul; com token de gestor, as 12 exceções e 1 pendência.
- [x] **Step 5: Commit** `feat: validate jwt and scope api access by regional`.
