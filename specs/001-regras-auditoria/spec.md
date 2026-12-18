# 001 — Regras de auditoria (exceções)

Status: rascunho, aguardando aprovação da Fernanda.

## Por quê

A plataforma audita faturas SAP e medições de campo contra o contrato vigente na data de execução do serviço. O auditor precisa ver exceções objetivas, com memória de cálculo, para decidir se aprova ou rejeita cada alerta.

## Decisão da Fernanda

Entram no escopo as 6 exceções abaixo.

## Exceções

| Código | Nome | Condição |
|--------|------|----------|
| E1 | PRECO_DIVERGENTE | `vl_unitario_cobrado` diferente do `vl_unitario` da LPU vigente em `dt_execucao_servico` |
| E2 | FATURAMENTO_FORA_VIGENCIA | `dt_execucao_servico` posterior à data de corte do encerramento antecipado, dentro de uma suspensão, ou fora do período vigente (início até fim, incluindo prorrogação) |
| E3 | ESTOURO_SALDO | total faturado menos estornado passa o teto inicial somado aos aditivos |
| E4 | SLA_ABAIXO_META | `pct_sla_atingido` menor que a meta (padrão 98%) sem deflator aplicado na fatura |
| E5 | FATURA_SEM_BOLETIM | `id_boletim_ref` nulo, ou `qtd_faturada` maior que `qtd_medida` |
| E6 | ESTORNO_INCONSISTENTE | estorno sem fatura original, ou maior que o valor faturado |

## Princípios

- Detecção, vigência e saldo são 100% determinísticos, sem IA.
- Datas em `DD/MM/YYYY` são normalizadas na ingestão.
- Estornos chegam em valor absoluto positivo e são tratados como subtração.
- A data que vale para vigência e preço é a de execução do serviço, nunca a de emissão da NF nem a de aprovação.
- Fatura sem boletim não permite resolver preço nem vigência; vira E5 e as demais regras que dependem de boletim ficam pendentes.

## Dependência com IA

Suspensões, datas de corte e aditivos aparecem em texto livre (`ds_obs_juridica` e anexos do GED). A IA extrai esses eventos como sugestão; só depois da aprovação humana eles viram eventos estruturados que o motor determinístico usa.

## Perguntas em aberto

1. **Deflator de SLA (E4):** como o deflator é calculado e onde ele aparece na fatura?
2. **Tolerância de preço (E1):** diferença exata ou há margem de arredondamento?
3. **Estouro de saldo (E3):** considera o saldo em ordem de emissão da NF ou de execução do serviço?
4. **Severidade:** as exceções têm gravidade diferente na listagem?
5. **Encerramento com residual:** faturas de serviços executados antes do corte, emitidas depois dele, são válidas?
