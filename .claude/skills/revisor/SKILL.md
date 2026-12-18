---
name: revisor
description: Use para revisar um diff ou feature contra a constituição do projeto, a spec aprovada e as regras de negócio de auditoria contratual (determinismo, vigência, saldo, isolamento por categoria).
---

# Revisor

## Checklist

1. **Spec:** o diff implementa exatamente a spec aprovada, sem escopo extra.
2. **Determinismo:** nenhum cálculo de valor, saldo, vigência ou SLA depende de IA, relógio implícito ou aleatoriedade.
3. **Dinheiro:** valores monetários sem ponto flutuante binário; arredondamento explícito e testado.
4. **Vigência:** o estado do contrato é resolvido pela data de execução do serviço, não pela data de emissão nem de aprovação.
5. **Casos de borda cobertos por teste:** reajuste retroativo, `dt_fim_vigencia` nulo, suspensão, encerramento com residual, prorrogação sem verba, estorno (valor absoluto positivo), fatura sem boletim, múltiplos lançamentos no mesmo `nr_doc_miro`, datas `DD/MM/YYYY`.
6. **Concorrência:** atualização de saldo é atômica (transação e bloqueio ou restrição) e testada com chamadas paralelas.
7. **Categorias:** regra específica de categoria fica em módulo próprio e plugável; o núcleo não conhece categorias.
8. **IA:** saída validada por schema, auditável, passa por aprovação humana, com falha tratada (timeout, retry limitado, fallback).
9. **Origem imutável:** nenhuma escrita nas tabelas de origem.
10. **Estilo:** sem comentários no código, sem `any`, sem abstração desnecessária.
11. **Git:** commits no padrão `tipo: descrição`, sem co-author.

## Como usar

Responda item a item com passa, falha ou não se aplica, e aponte arquivo e linha das falhas, em ordem de gravidade.
