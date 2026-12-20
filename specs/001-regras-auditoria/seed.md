# 001 — Contratos de exemplo do seed

Status: lista aprovada em 2026-12-19. Valores inventados, datas de origem em `DD/MM/YYYY`.

## Categorias

- LIMP (limpeza): meta de SLA 98%, desconto proporcional, arredondamento meio para cima, prazo residual de 90 dias.
- ELET (manutenção elétrica): meta de SLA 95%, demais padrões.
- VIGI (vigilância): prazo residual de 60 dias, demais padrões.

## Contratos

| # | Contrato | Categoria, regional | O que testa | Resultado esperado |
|---|----------|---------------------|-------------|--------------------|
| 1 | C-001 | LIMP, Sul | Contrato limpo, de controle | Nenhuma exceção |
| 2 | C-002 | LIMP, Sul | Reajuste retroativo de R$ 10 para R$ 11 desde 01/05, com `dt_fim_vigencia` nulo no preço antigo | Serviço de abril cobrado a R$ 11 gera E1; serviço de maio cobrado a R$ 11 está certo |
| 3 | C-003 | LIMP, Nordeste | SLA 93%, 100 m² a R$ 100 o m² | Fatura de R$ 10.000 gera E4 a maior; fatura de R$ 9.000 gera E4 a menor; fatura de R$ 9.489,81 gera exceção por 1 centavo |
| 4 | C-004 | ELET, Sudeste | SLA 96% em categoria de meta 95% | Sem E4, enquanto o mesmo SLA em LIMP geraria alerta |
| 5 | C-005 | LIMP, Sul | Prorrogação sem verba: fim original 31/03, prorrogado até 30/06 | Serviço em maio é válido; serviço em julho gera E2 |
| 6 | C-006 | VIGI, Nordeste | Suspensão só em texto livre (`ds_obs_juridica` e GED), de 10/03 a 20/03 | Sugerida pela IA; depois de aprovada, serviço dentro do período gera E2; antes de aprovar, não gera |
| 7 | C-007 | LIMP, Sudeste | Encerramento antecipado, corte em 30/06, com faturamento residual | Nota emitida em 10/07 por serviço de 20/06 é válida; serviço executado em 05/07 gera E2 |
| 8 | C-008 | VIGI, Sul | Residual fora do prazo, corte em 30/06, prazo de 60 dias | Nota de 15/12 por serviço de 20/06 gera E8 |
| 9 | C-009 | ELET, Sul | Teto de R$ 120.000; nota A (serviço de fevereiro, emitida em abril) de R$ 70.000 e nota B (março) de R$ 60.000 | Nota B consome primeiro; nota A gera E3; base do teste de duas faturas simultâneas |
| 10 | C-010 | LIMP, Nordeste | Fatura sem boletim; quantidade faturada 120 m² para 100 m² medidos | E5 (baixa) e E7 (alta) |
| 11 | C-011 | ELET, Nordeste | Doc 5001 (fatura R$ 10.000, estorno R$ 3.000), doc 5002 (só estorno R$ 500), doc 5003 (fatura R$ 1.000, estorno R$ 1.500) | 5001 sem exceção; 5002 e 5003 geram E6; estorno devolve saldo |
| 12 | C-012 | LIMP, Sudeste | Aditivo financeiro de +R$ 20.000 que evita estouro de saldo; texto jurídico sem informação útil | Sem E3 após o aditivo aprovado; a IA não extrai nada do texto vazio e nenhum evento é criado |
| 13 | C-013 | LIMP, Sul | Boletim sem preço da LPU vigente na data de execução | Nenhuma exceção; uma pendência SEM_PRECO_VIGENTE |

## Volume

De 3 a 6 movimentos por contrato, cerca de 50 linhas de faturas no total, com as medições e os preços correspondentes.
