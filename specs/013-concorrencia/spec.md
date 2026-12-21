# Spec 013 — Concorrência sem lacunas

Status: aprovada em 2026-12-21. Decisão de 2026-12-21: "quero que não tenha nenhuma lacuna em relação à concorrência […] documentar na arquitetura o que foi feito para não ter […] deadlock".

## Problemas encontrados

1. **Auditoria lê antes de travar.** `audit()` lê eventos, preços, medições e movimentos e consolida o saldo fora da trava do contrato; só a gravação fica dentro de `pg_advisory_xact_lock`. Duas auditorias do mesmo contrato (por exemplo, uma disparada pela aprovação de uma sugestão) podem gravar fora de ordem, e o cálculo mais velho sobrescreve o mais novo (lost update).
2. **Ingestão trava vários contratos em ordem não fixa.** A ingestão roda numa transação só e, em `markPending`, pega a trava de cada contrato na ordem dos documentos, depois de já ter gravado linhas de outras tabelas. Transações que pegam as mesmas travas em ordens diferentes podem entrar em deadlock.
3. **Sem nova tentativa em deadlock ou falha de serialização.** O Postgres desfaz uma das transações (erros `40P01` e `40001`) e hoje isso vira erro 500.

## O que muda

- Auditoria: uma transação só, com a trava do contrato como primeiro comando, cobrindo leitura, saldo (`SELECT … FOR UPDATE` e `version`) e gravação.
- Ordem única de travas: toda transação que trava mais de um contrato trava todos logo no início, em ordem crescente de código do contrato, antes de ler ou gravar linhas.
- Nova tentativa: até 3 tentativas, com espera curta e aleatória, só para `40P01` (deadlock) e `40001` (serialização). Outros erros sobem como hoje.
- Prazo de espera: `lock_timeout` na transação, para uma espera longa virar erro claro (409 "contrato ocupado, tente de novo") em vez de travar a requisição.

## Casos de uso que viram teste

| Caso | Entrada | Esperado |
|---|---|---|
| Auditorias paralelas | 2 auditorias do mesmo contrato, uma depois de aprovar sugestão | resultado final reflete o estado mais novo |
| Saldo exato | 2 faturas ao mesmo tempo que juntas passam o teto | só uma consome; a outra gera E3 |
| Ingestão + decisão | ingestão rodando e decisão de sugestão no mesmo contrato | as duas terminam, sem deadlock |
| Deadlock forçado | erro `40P01` simulado na 1ª tentativa | 2ª tentativa conclui |
| Decisão dupla | 2 decisões no mesmo alerta | 1 grava, a outra recebe 409 (já existe) |

## Fora do escopo

Limite de requisições (fica na trilhaB, spec 011).
