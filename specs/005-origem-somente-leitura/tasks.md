# Tarefas 005

## Task 1: Papel de aplicação sem escrita na origem

**Files:**
- Create: `scripts/provisionar-papeis.sql` (ou equivalente executável no container), `src/prisma/papeis.int-spec.ts`
- Modify: `Dockerfile`, `docker-compose.yml`, `.env.example`, `package.json` (scripts), `jest.int.json`/setup dos testes de integração, `src/seed/main.ts` e o que mais usar a conexão, `README.md`

**Interfaces:**
- Produces: variáveis `DATABASE_URL` (aplicação), `DATABASE_URL_ADMIN` (administrador) e `APP_DB_PASSWORD`; papel de banco `trilha_app`.

- [ ] **Step 1: Testes.** Integração, conectada como `trilha_app`: `SELECT` em cada uma das 5 tabelas de origem funciona; `INSERT`, `UPDATE`, `DELETE` e `TRUNCATE` em cada uma delas falham com permissão negada; `INSERT`, `UPDATE` e `DELETE` em tabelas de `auditoria` funcionam; criar tabela ou alterar estrutura falha; rodar o provisionamento duas vezes não dá erro e mantém as permissões; a senha do papel não aparece em nenhuma saída.
- [ ] **Step 2: Ver falhar.**
- [ ] **Step 3: Implementar.** Todos os testes existentes continuam passando (os de integração com o administrador).
- [ ] **Step 4: Verificar.** `npx prisma validate`, `npx tsc --noEmit`, `npm test`, `npm run test:int`; no Docker do zero a API sobe com o papel da aplicação, o seed roda com o administrador, e `GET /excecoes` e `GET /pendencias` (token de gestor) continuam com as 12 exceções e 1 pendência; uma escrita na origem pela conexão da aplicação, feita por `docker compose exec`, é recusada.
- [ ] **Step 5: Commit** `feat: restrict the api database role to read-only on origem`.
