# 001 — Regras de auditoria (exceções)

Status: aprovada.

## Por quê

A plataforma audita faturas SAP e medições de campo contra o contrato vigente na data de execução do serviço. O auditor precisa ver exceções objetivas, com memória de cálculo, para decidir se aprova ou rejeita cada alerta.

## Decisão da Fernanda

Entram no escopo as 8 exceções abaixo (as 6 iniciais, mais E7 e E8 criadas na entrevista).

## Exceções

| Código | Nome | Condição |
|--------|------|----------|
| E1 | PRECO_DIVERGENTE | `vl_unitario_cobrado` diferente do `vl_unitario` da LPU vigente em `dt_execucao_servico` |
| E2 | FATURAMENTO_FORA_VIGENCIA | `dt_execucao_servico` posterior à data de corte do encerramento antecipado, dentro de uma suspensão, ou fora do período vigente (início até fim, incluindo prorrogação) |
| E3 | ESTOURO_SALDO | total faturado menos estornado passa o teto inicial somado aos aditivos |
| E4 | SLA_ABAIXO_META | `pct_sla_atingido` menor que a meta (padrão 98%) sem deflator aplicado na fatura |
| E5 | FATURA_SEM_BOLETIM | `id_boletim_ref` nulo |
| E6 | ESTORNO_INCONSISTENTE | estorno sem fatura original no mesmo `nr_doc_miro` e contrato, ou estornos do documento somando mais que as faturas do documento |
| E7 | QUANTIDADE_ACIMA_DO_MEDIDO | `qtd_faturada` maior que `qtd_medida` do boletim referenciado |
| E8 | FATURA_RESIDUAL_FORA_DO_PRAZO | contrato com encerramento antecipado e `dt_emissao_nf` posterior à data de corte somada ao prazo máximo de faturamento residual |

## Princípios

- Detecção, vigência e saldo são 100% determinísticos, sem IA.
- Datas em `DD/MM/YYYY` são normalizadas na ingestão.
- Estornos chegam em valor absoluto positivo e são tratados como subtração.
- A data que vale para vigência e preço é a de execução do serviço, nunca a de emissão da NF nem a de aprovação.
- Fatura sem boletim não permite resolver preço nem vigência; vira E5 e as demais regras que dependem de boletim ficam pendentes.

## Dependência com IA

Suspensões, datas de corte e aditivos aparecem em texto livre (`ds_obs_juridica` e anexos do GED). A IA extrai esses eventos como sugestão; só depois da aprovação humana eles viram eventos estruturados que o motor determinístico usa.

## Decisões da Fernanda

- 2026-12-18 — SLA (E4): o desconto proporcional é a regra padrão: valor devido = quantidade medida × preço da LPU × (SLA atingido ÷ meta). Cada categoria pode trocar a regra de desconto (por exemplo, faixas) e trocar a meta; 98% é só o padrão.
- 2026-12-18 — Meta e regra de desconto valem só por categoria. O contrato herda da sua categoria. Exceção por contrato fica fora do escopo.
- 2026-12-18 — Tolerância de preço (E1 e E4): nenhuma. Qualquer diferença em centavos entre o valor cobrado e o valor devido é exceção.
- 2026-12-18 — A diferença vale nos dois sentidos: cobrança a maior e cobrança a menor são exceções, e a exceção informa o sentido.
- 2026-12-18 — SLA igual ou acima da meta não tem desconto. O desconto só entra abaixo da meta.
- 2026-12-18 — Estouro de saldo (E3): o saldo é consumido na ordem da data de emissão da NF. Preço e vigência continuam pela data de execução do serviço.
- 2026-12-18 — A exceção E5 foi separada em duas: E5 (fatura sem boletim) e E7 (quantidade faturada acima da medida), para terem gravidades diferentes.
- 2026-12-18 — Gravidade por tipo validada: alta para E3 (estouro de saldo) e E2 (faturamento fora da vigência); média para E1 (preço divergente), E4 (SLA abaixo da meta) e E6 (estorno inconsistente); baixa para E5 (fatura sem boletim).
- 2026-12-18 — Gravidade da E7 (quantidade acima da medida): alta.
- 2026-12-18 — Encerramento com residual: nota emitida depois do corte por serviço executado antes do corte é válida, mas só dentro de um prazo máximo. Passado o prazo, vira a exceção nova E8. O prazo é configurável por categoria.
- 2026-12-18 — Prazo padrão da nota residual (E8): 90 dias.
- 2026-12-18 — Gravidade da E8 (nota residual fora do prazo): média, já que o prazo de 90 dias é o filtro.
- 2026-12-18 — Arredondamento: dinheiro é decimal exato, nunca ponto flutuante. Só o valor devido de cada item, depois do desconto de SLA, é fechado em centavos com meio para cima. As demais contas não arredondam. A memória de cálculo mostra o valor exato e o arredondado. A regra de arredondamento é configurável por categoria, e o padrão é meio para cima.
- 2026-12-18 — O prazo da E8 conta a partir da data de corte, em dias corridos.
- 2026-12-18 — SLA acima da meta não gera acréscimo: o fator do desconto nunca passa de 1.
- 2026-12-19 — Ligação do estorno com a fatura original (E6): pelo número do documento. O estorno pertence às faturas do mesmo `nr_doc_miro` e do mesmo contrato. É E6 quando o documento não tem fatura, ou quando os estornos somados passam das faturas somadas. Leitura adotada do dado de origem, que não traz referência explícita.
- 2026-12-20 — Pendências: movimento com boletim e sem preço da LPU vigente na data de execução não vira exceção. É gravado como pendência (motivo SEM_PRECO_VIGENTE) e listado numa lista própria, `GET /pendencias`, sem gravidade e sem aprovar ou rejeitar. Reauditar o contrato remove a pendência quando o preço passa a existir.
- 2026-12-18 — Severidade: cada tipo de exceção tem uma gravidade fixa (alta, média ou baixa), e a lista vem ordenada da mais grave para a menos grave.

## Casos de uso validados

| Caso | Entrada | Resultado esperado | Decisão |
|------|---------|--------------------|---------|
| SLA abaixo da meta | 100 m², R$ 100 o m², SLA 93%, meta 98%, fatura R$ 10.000,00 | valor devido R$ 9.489,80; exceção E4 com diferença de R$ 510,20 | desconto proporcional |
| Diferença de 1 centavo | valor devido R$ 9.489,80, fatura R$ 9.489,81 | exceção | sem tolerância |
| Cobrança a menor | valor devido R$ 9.489,80, fatura R$ 9.000,00 | exceção, sentido "a menor", diferença de R$ 489,80 | dois sentidos |
| SLA exatamente na meta | SLA 98,00%, meta 98%, fatura igual ao valor sem desconto | sem desconto, sem exceção E4 | igual ou acima da meta não desconta |
| Estouro por ordem de emissão | teto R$ 120.000; NF A (serviço de fevereiro, emitida em abril) R$ 70.000; NF B (serviço de março, emitida em março) R$ 60.000 | NF B consome R$ 60.000 primeiro; NF A estoura o teto em R$ 10.000 e recebe E3 | saldo por data de emissão |
| Estorno dentro do documento | doc 5001: FATURA R$ 10.000 e ESTORNO R$ 3.000 | sem exceção | ligação pelo documento |
| Estorno sem fatura no documento | doc 5002: só ESTORNO R$ 500 | exceção E6 | ligação pelo documento |
| Estorno maior que a fatura | doc 5003: FATURA R$ 1.000 e ESTORNO R$ 1.500 | exceção E6 | ligação pelo documento |
| Sem preço vigente | boletim executado em 05/01, LPU começando em 01/02, fatura de R$ 100 por m² | nenhuma exceção E1 ou E4; uma pendência SEM_PRECO_VIGENTE em `GET /pendencias` | pendências em lista própria |
| Categoria sem regra própria | categoria nova sem configuração | usa meta de 98% e desconto proporcional | regra padrão |

## Propostas da IA, não validadas

Nenhuma.

## Perguntas em aberto

Nenhuma.
