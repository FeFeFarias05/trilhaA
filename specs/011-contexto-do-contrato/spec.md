# Spec 011 — Contexto do contrato para o assistente

Status: aprovada em 2026-12-20 ("Approve both").

## Por quê

O assistente `/contracts/:id/ask` da trilhaB (spec 007) responde só a partir dos dados do contrato ("Contract data, cited", 2026-12-20). A trilhaA é a dona desses dados e dos cálculos; ela entrega o contexto pronto, e a IA só lê.

## Rota

`GET /contratos/:cdContrato/contexto`, AUDITOR (só a própria regional; outra regional responde 404) e GESTOR. Resposta:

- `contrato`: código, categoria, regional, início, fim original, fim efetivo hoje (com prorrogações e encerramento aprovados), teto inicial e saldo atual.
- `eventos`: só os APROVADOS (tipo, datas, valor, origem e trecho literal). Sugestões não aprovadas e obsoletas ficam fora, porque ainda não são fatos.
- `precos`: todos os preços da LPU do contrato (item, valor unitário, início e fim de vigência, aditivo de origem).
- `clausulas`: tipo, aditivo e texto literal.
- `excecoes`: as abertas (código, competência, valor cobrado, devido, diferença e sentido).

Valores como texto com ponto decimal, datas `AAAA-MM-DD`, tudo determinístico. Sem dados pessoais além do que já existe no texto das cláusulas; o BFF mascara antes de mandar à IA.

## Limites

- No máximo 200 eventos, 500 preços, 50 cláusulas e 100 exceções, em ordem cronológica. Se algum passar, o campo `truncado` lista quais, e o assistente avisa que a resposta pode estar incompleta.
- Código do contrato validado com o mesmo padrão das outras rotas (até 30 caracteres, letras, números, hífen e sublinhado); fora disso, 404.
- O fim efetivo é calculado com todas as prorrogações e encerramentos aprovados, numa consulta separada, mesmo quando a lista de eventos é cortada.

## Aceite (cada linha vira teste)

| Caso | Resultado |
|---|---|
| AUDITOR da regional pede o contexto | 200 com os cinco blocos |
| AUDITOR de outra regional | 404 |
| GESTOR | 200 para qualquer regional |
| Contrato inexistente ou código inválido | 404 |
| Evento SUGERIDO, REJEITADO ou OBSOLETO | fora de `eventos` |
| Contrato com encerramento aprovado | fim efetivo é a data de corte |
| Saldo | igual ao do serviço de saldo |
