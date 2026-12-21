# Plano — Spec 013

1. `src/prisma/locks.ts`: `lockContracts(tx, codes)` ordena, remove repetidos e chama `pg_advisory_xact_lock(hashtext(code))` para cada um; `withRetry(fn)` repete até 3 vezes em `40P01`/`40001` com espera de 20–120 ms.
2. `audit.service.ts`: mover leituras e consolidação de saldo para dentro da mesma transação; `BalanceService.consolidate` passa a receber o `tx`.
3. `ingestion.service.ts`: antes de gravar, ler os códigos de contrato da origem e chamar `lockContracts` com todos; `markPending` deixa de travar por documento.
4. Decisões, sugestões e extração passam a usar `lockContracts` e `withRetry`.
5. `SET LOCAL lock_timeout = '10s'` nas transações que travam; erro `55P03` vira 409.
6. Testes de integração dos casos da spec.
7. `ARCHITECTURE.md`: seção "Concorrência" com travas, ordem, novas tentativas, fila de extração com prazo, histórico imutável e o limite compartilhado da trilhaB.
