# Spec 007 — Decisão humana sobre exceções

Status: aprovada.

## Por quê

O desafio pede fluxo de decisão humana com feedback estruturado ao rejeitar alertas. Hoje a tabela `decisao_excecao` existe, mas nenhuma rota grava nela e toda exceção fica `ABERTA` para sempre. O par desta spec na trilhaB é a spec 003.

## Decisões (todas da Fernanda, 2026-12-20)

- Só o AUDITOR decide, e só exceções da própria regional. O GESTOR continua só leitura.
- Ao rejeitar: motivo de uma lista fechada e comentário obrigatório.
- Uma decisão pode ser revista, mas só reabrindo: o auditor justifica, a exceção volta para `ABERTA` e alguém decide de novo. Não existe troca direta entre `APROVADA` e `REJEITADA`.
- O pedido de análise feito pelo GESTOR fica fora do escopo e vai para o `DECISIONS.md` como evolução.

## O quê

### Ações e transições

| Ação | Status antes | Status depois | Motivo da lista | Comentário |
|------|--------------|---------------|-----------------|------------|
| `APROVAR` | `ABERTA` | `APROVADA` | proibido | opcional, até 500 caracteres |
| `REJEITAR` | `ABERTA` | `REJEITADA` | obrigatório | obrigatório, 10 a 500 caracteres |
| `REABRIR` | `APROVADA` ou `REJEITADA` | `ABERTA` | proibido | obrigatório, 10 a 500 caracteres |

Motivos de rejeição: `PRECO_NEGOCIADO_FORA_DA_LPU`, `MEDICAO_CORRIGIDA_EM_CAMPO`, `ADITIVO_NAO_REGISTRADO`, `ERRO_DE_CADASTRO_NA_ORIGEM`, `OUTRO`.

### Rotas

- `POST /excecoes/:id/decisoes` (só AUDITOR). Corpo: `acao`, `statusEsperado` (o status que o auditor estava vendo), `motivo` e `comentario` conforme a tabela.
  - 201: devolve a exceção com o novo status e a decisão gravada.
  - 400: corpo inválido (campo faltando, motivo fora da lista, comentário fora do tamanho, motivo enviado onde é proibido, campo desconhecido).
  - 403: GESTOR.
  - 404: exceção inexistente ou de outra regional (mesma resposta, para não revelar que existe).
  - 409: o status atual é diferente de `statusEsperado`, ou a ação não vale para o status atual. Nada é gravado.
- `GET /excecoes/:id/decisoes` (AUDITOR da regional e GESTOR). Devolve `{ id, cdRegional, status, decisoes: [...] }`, com as decisões da mais antiga para a mais nova: `acao`, `motivo`, `comentario`, `decisor` (o `sub` do token) e `dtDecisao`. 404 para inexistente ou de outra regional.
- `GET /excecoes` passa a trazer `obsoleta` (booleano) em cada item.

### Regras

- Histórico só cresce. Cada ação é uma linha nova em `decisao_excecao`; nenhuma é alterada ou apagada. O status da exceção reflete a última ação.
- Concorrência: a troca de status e a gravação da decisão acontecem numa transação, e a troca só vale se o status no banco ainda for `statusEsperado`. Duas ações simultâneas sobre a mesma exceção: uma recebe 201 e a outra 409.
- Reauditoria:
  - Exceção decidida (`APROVADA` ou `REJEITADA`) continua intacta, como hoje.
  - Exceção `ABERTA` sem histórico que deixa de ser detectada continua sendo apagada, como hoje.
  - Exceção `ABERTA` com histórico (foi reaberta) que deixa de ser detectada **não é apagada**: fica com `obsoleta = true`. Se voltar a ser detectada, `obsoleta` volta a `false`.
- Privacidade: o comentário é texto livre do auditor. Não entra na memória de cálculo nem em logs. A tela orienta a não escrever dados pessoais.

## Decisões de implementação (minhas, a Fernanda pode trocar)

- O papel de banco da aplicação (`trilha_app`) perde `UPDATE` e `DELETE` em `decisao_excecao`, para o histórico só crescer por permissão do banco, não só por convenção (mesma ideia da spec 005).
- `decisor` guarda o `sub` do token (id do usuário no BFF), não o e-mail.

## Fora do escopo

Pedido de análise pelo GESTOR, decisão em lote, notificação, troca direta de decisão.

## Aceite

- Testes de integração cobrindo cada linha da tabela de transições, cada 400, 403, 404 de outra regional, 409 por `statusEsperado` desatualizado e 409 por ação inválida no status.
- Teste com duas decisões em paralelo sobre a mesma exceção: exatamente uma 201 e uma 409, e uma única linha nova no histórico.
- Teste de reauditoria: reaberta e não detectada fica com `obsoleta = true` e mantém o histórico; detectada de novo volta a `false`.
- Teste de permissão: `trilha_app` não consegue `UPDATE` nem `DELETE` em `decisao_excecao`.
