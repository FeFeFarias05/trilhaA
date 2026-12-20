# Plano 008

Status: aprovado.

- Prisma: enum `TipoClausula` e modelo `Clausula` (`cdContrato`, `tipo`, `nrAditivo?`, `texto`, `idAnexo`), uma migração.
- Seed: `nrAditivoOrigem` nos preços depois do primeiro (`ADITIVO-n`); para cada contrato, um documento GED `CONTRATO` com as cláusulas de prazo, preço (uma por versão), SLA e teto, e as linhas de `clausula` com o trecho literal desse documento. Passo idempotente, que também roda num banco já semeado.
- `vigencia.ts` exporta `fimEfetivo`, usado por `avaliarVigencia` e pelo workspace.
- `WorkspaceService` em `src/workspace`: monta excecao, competência, linha do tempo, vigente na competência e cláusula pela regra por código (função pura `clausulaDoAlerta`, com teste unitário).
- Rota `GET /excecoes/:id/workspace` no `ExcecoesController`, reaproveitando a serialização da listagem.
- Testes de integração com o seed para os casos do aceite; teste de privacidade das cláusulas.
- README: rota nova.
