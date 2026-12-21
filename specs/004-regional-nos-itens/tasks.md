# Tarefas 004

## Task 1: cdRegional nos itens de exceções e pendências

**Files:**
- Modify: `src/excecoes/auditoria.service.ts`, `src/excecoes/excecoes.controller.ts`, os testes de controller e de integração correspondentes, `README.md`

**Interfaces:**
- Produces: itens de `GET /excecoes` e `GET /pendencias` com o campo `cdRegional: string`.

- [x] **Step 1: Testes.** Integração: `listar` e `listarPendencias` devolvem `cdRegional` igual ao do contrato; o auditor Sul recebe só itens com `cdRegional: "Sul"`; o gestor recebe regionais diversas; o conjunto e a ordem dos itens não mudam. Controller: o campo aparece no JSON de resposta das duas rotas.
- [x] **Step 2: Ver falhar.**
- [x] **Step 3: Implementar** a inclusão do campo, sem mudar mais nada.
- [x] **Step 4: Verificar.** `npx prisma validate`, `npx tsc --noEmit`, `npm test`, `npm run test:int`; no Docker do zero, com token de gestor, as 12 exceções trazem `cdRegional` (Sul 4, Nordeste 7, Sudeste 1) e a pendência traz `Sul`.
- [x] **Step 5: Commit** `feat: include regional in exception and pending list items`.
