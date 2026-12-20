---
name: grill-me
description: Use antes de aprovar qualquer spec ou quando houver regra de negócio em aberto. Entrevista a Fernanda uma pergunta por vez, em português simples e com exemplo numérico, para validar todos os casos de uso e gravar as decisões na spec.
---

# Grill me

Entrevista para fechar regras e casos de uso antes de qualquer implementação. A Fernanda decide; a IA pergunta, propõe e registra.

## Regras da entrevista

1. Uma pergunta por vez. Nunca uma lista de perguntas.
2. Português simples. Todo termo técnico ou de negócio é explicado na primeira vez em que aparece.
3. Cada pergunta traz um exemplo com números ou datas reais, como "fatura de R$ 10.000, SLA de 93%".
4. Quando houver escolhas, mostre de 2 a 3 opções com o que cada uma custa e diga qual você recomenda. A Fernanda escolhe.
5. Se ela disser "decide você" ou "chega", proponha algo concreto e marque como "proposta da IA, não validada".
6. Nunca implemente, nunca aprove a spec e nunca preencha uma decisão que ela não deu.
7. Construa cada pergunta sobre a resposta anterior, expondo a consequência ou o caso que ela pode ter esquecido.

## Casos que precisam ser percorridos

Para cada regra ou exceção da spec, pergunte o comportamento esperado nestes casos, quando aplicáveis:

- reajuste de preço retroativo e `dt_fim_vigencia` nulo
- prorrogação de prazo sem verba
- suspensão do contrato
- encerramento antecipado com faturamento residual (serviço executado antes do corte, nota emitida depois)
- estorno (vem em valor absoluto positivo), estorno sem fatura original e estorno maior que a fatura
- fatura sem boletim de campo e quantidade faturada maior que a medida
- vários lançamentos no mesmo `nr_doc_miro`
- datas em `DD/MM/YYYY` inválidas ou fora de ordem
- SLA abaixo da meta, SLA exatamente na meta e SLA acima da meta
- saldo: duas faturas ao mesmo tempo, saldo exato, saldo negativo
- contratos de categorias diferentes com regras diferentes
- IA: falha ou timeout, sugestão rejeitada, sugestão aprovada, texto sem nenhuma informação útil
- trilhaB: usuário de outra regional, rejeição de alerta com feedback, minuta lenta sem travar os dados financeiros

## Como registrar

Ao final de cada bloco de perguntas, atualize a spec em `specs/NNN-tema/spec.md`:

- **Decisões da Fernanda:** uma linha por decisão, com data, exatamente como ela respondeu.
- **Casos de uso validados:** tabela com caso, entrada, resultado esperado e a decisão que o define. Cada linha vira um teste.
- **Perguntas em aberto:** o que ainda não foi respondido, sem apagar nada.
- **Propostas da IA, não validadas:** tudo que ela deixou para você decidir.

Termine com um resumo curto do que foi decidido e do que falta, e pergunte qual caso ela quer percorrer em seguida.
