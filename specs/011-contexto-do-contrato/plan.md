# Plano — Spec 011

- Novo módulo `src/contratos/` com `ContratosController` (`GET contratos/:cdContrato/contexto`, papéis AUDITOR e GESTOR, regional do token) e `ContratosService.contexto(cdContrato, regional?)`.
- DTO de parâmetro com `@Matches(/^[A-Za-z0-9-]{1,20}$/)`; inválido vira 404 no serviço, como `localizar` das sugestões.
- O serviço busca contrato (filtro de regional na consulta), eventos APROVADOS, preços, cláusulas e exceções ABERTAS em paralelo, com `take` = limite + 1 para detectar `truncado`.
- Fim efetivo com `fimEfetivo` de `vigencia/vigencia.ts`; saldo lido de `SaldoContrato` (o mesmo que o serviço de saldo mantém). Dinheiro com `dinheiro` de `excecoes/excecao-publica.ts`.
- Testes: unitário do controller (validação) e integração do serviço com o seed, cobrindo a tabela de aceite.
