# Tarefas 002

## Task 1: Interface de detector, registro e execução

**Files:**
- Create: `src/excecoes/detector.ts`, `src/excecoes/registro-detectores.ts`, `src/excecoes/registro-detectores.spec.ts`
- Modify: `src/excecoes/tipos.ts`, `src/excecoes/detectores/item.ts`, `detectores/vigencia.ts`, `detectores/saldo.ts` (somente exportar como detectores, sem mudar lógica), `src/excecoes/auditoria.service.ts`, `src/excecoes/excecoes.module.ts`, `README.md`

**Interfaces:**
- Produces: `DetectorMovimento`, `DetectorContrato`, `ContextoContrato`, `RegistroDetectores.registrar(cdCategoria: string, detector: DetectorMovimento | DetectorContrato)`, `RegistroDetectores.detectoresDe(cdCategoria: string)`, `executarDetectores(movimentos, ctxContrato, detectores)` pura.

- [x] **Step 1: Escrever os testes.** Unitários: categoria sem extras recebe só os 8 comuns; categoria com extra recebe os 8 mais o extra; o extra de uma categoria não aparece em outra; detector extra fictício de movimento e de contrato devolvem exceções que `executarDetectores` junta às dos comuns; a ordem é comuns primeiro, extras depois.
- [x] **Step 2: Ver falhar.** `npm test`.
- [x] **Step 3: Implementar** a interface, o registro e a função pura; trocar a lista fixa de `auditar` por `detectoresDe`.
- [x] **Step 4: Verificar.** `npx prisma validate`, `npx tsc --noEmit`, `npm test` e `npm run test:int` passam sem alterar nenhuma asserção existente; no Docker a partir do zero, `GET /excecoes` continua com E1:1 E2:2 E3:1 E4:3 E5:1 E6:2 E7:1 E8:1 e `GET /pendencias` com 1 item.
- [x] **Step 5: README (pt-BR).** Seção curta: como registrar um detector extra por categoria.
- [x] **Step 6: Commit** `refactor: run category detectors through a strategy registry`.
