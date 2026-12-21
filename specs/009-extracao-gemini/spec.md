# Spec 009 — Extração de eventos com Gemini

Status: aprovada (2026-12-20, "Approve as is", incluindo as propostas da IA).

## Por quê

O PDF pede, na trilha A, "extração incremental com Gemini (configurável via .env para chave real ou mock); fluxo de aprovação humana e tratamento de resiliência/falhas na integração com IA". Hoje os eventos "sugeridos pela IA" são inseridos direto pelo seed; não há chamada ao Gemini nem rota para aprovar ou rejeitar uma sugestão. O desenho já está no `ARCHITECTURE.md`: hash do texto para não extrair duas vezes, uma tarefa por documento novo, resposta validada contra um esquema, tentativas com espera crescente, `GEMINI_MODE=mock` com respostas fixas, e tudo que vem da IA entra como `SUGERIDO`.

## Decisões da Fernanda

- 2026-12-20, disparo: "É a opção A" — junto com a ingestão, em segundo plano. Documento com texto novo (hash diferente) vira pendente; um processador dentro da API extrai um por vez, até 3 tentativas com espera crescente (2 s e depois 4 s), depois marca como falhou. Exceções e saldo nunca esperam a IA.
- 2026-12-20, mock: "sim" para a opção B — com `GEMINI_MODE=mock`, um leitor de padrões de texto (um padrão por tipo de evento: suspensão, prorrogação, encerramento antecipado, aditivo de valor); documento sem padrão conhecido devolve nenhum evento. A resposta passa pelas mesmas validações da resposta real. Cada sugestão grava a origem (`mock: leitor de padrões` ou o nome do modelo Gemini), visível para o auditor, para cumprir o "auditável" do PDF.
- 2026-12-20, onde aprovar: "A" — rota na trilhaA e aba "Sugestões da IA" no cockpit (spec própria na trilhaB depois desta), com contrato, tipo, datas, trecho literal, arquivo e origem, e botões Aprovar e Rejeitar. Só o AUDITOR da regional decide; o GESTOR só lê.
- 2026-12-20, depois de aprovar: "A" — a aprovação refaz a auditoria do contrato na mesma chamada (com a trava de concorrência existente); rejeitar não muda cálculo, a sugestão fica guardada como rejeitada.
- 2026-12-20, rejeição: "A" — motivo obrigatório de uma lista (DATA_ERRADA, TIPO_ERRADO, NAO_E_EVENTO, TRECHO_NAO_SUSTENTA, OUTRO) e comentário opcional de até 500 caracteres; aprovar é um clique, com comentário opcional. Serve para medir a taxa de rejeição por tipo de erro.
- 2026-12-20, trecho inexistente: "A" — a sugestão cujo trecho não está no texto do documento (comparando sem diferença de espaços e quebras de linha) é descartada; as outras do mesmo documento entram. O status do documento registra quantas foram descartadas e por quê, sem gravar o texto.
- 2026-12-20, conferência da sugestão: "deixa com essa conferência de datas e valores no trecho" — além do trecho existir no documento, cada data e cada valor da sugestão precisam aparecer escritos no próprio trecho citado (aceitando "20/03/2026", "20.03.2026" e "20 de março de 2026"; valores como "R$ 1.234,56"). Se não aparecerem, a sugestão é descartada como na decisão anterior. Conferência determinística, sem IA. Um segundo modelo revisor fica como evolução no DECISIONS.md.
- 2026-12-20, conferência do tipo (após a revisão): "Yes, require it" — o trecho precisa ter uma palavra do tipo sugerido: suspensão "suspens"; prorrogação "prorrog"; encerramento antecipado "encerr" ou "rescis"; aditivo "acresc"/"acrésc". Sem a palavra, a sugestão é descartada como `TIPO_FORA_DO_TRECHO`.
- 2026-12-20, decisão travada no banco (após a revisão): "Yes, add a trigger" — depois que a sugestão sai de `SUGERIDO`, um trigger no Postgres recusa qualquer mudança em `status`, `decidido_por`, `dt_decisao`, `motivo_rejeicao` e `comentario_decisao`, como a trilha append-only das exceções.
- 2026-12-20, reabrir sugestão: "faz o reabrir, que é a melhor forma para o sistema, não tem problema ter mais código" — igual às exceções: o AUDITOR da regional reabre uma sugestão aprovada ou rejeitada com justificativa de 10 a 500 caracteres; ela volta para `SUGERIDO`; reabrir uma aprovada refaz a auditoria do contrato. Cada decisão e reabertura é uma linha nova em `decisao_sugestao`, só de inserção. Substitui a proposta "decisão final, sem reabrir".
- 2026-12-20, sugestões antigas quando o texto muda: "Mark them obsolete" — quando o hash do texto de um documento muda, as sugestões dele ainda em `SUGERIDO` viram `OBSOLETO`: saem da lista, da linha do tempo e da conferência de repetição. Aprovadas e rejeitadas não mudam.
- 2026-12-20, rejeitada volta a ser sugerida: "Yes, keep as is" — com o texto alterado, uma sugestão igual a outra já rejeitada entra de novo para o auditor; a rejeição antiga fica no histórico.
- 2026-12-20, retenção: "Document a policy" — política escrita no ARCHITECTURE.md (5 anos após o fim do contrato, a confirmar com o jurídico; depois, apagam-se trecho e comentário). Sem limpeza automática nesta spec.
- 2026-12-20, quem limpa (segunda revisão): "Separate admin job" — a limpeza por retenção roda fora da API, como Cloud Run Job agendado com papel de banco próprio, que só apaga trecho e comentário vencidos e registra o que apagou.
- 2026-12-20, nomes e endereços (revisão do assistente): "Mask them too". Além dos dados com formato fixo, o texto enviado ao Gemini troca por `[ENDEREÇO]` logradouros (rua, avenida, travessa, alameda, rodovia, estrada, praça, largo) até a próxima vírgula, com o número, e por `[NOME]` nomes com iniciais maiúsculas depois de marcadores (Sr., Sra., Dr., Dra., assinado por, representado por, fiscal, gestor do contrato, responsável, testemunha, procurador). É uma heurística: nomes sem marcador e nomes de empresas em maiúsculas não são pegos; o risco residual fica registrado no ARCHITECTURE.md.
- 2026-12-20, trava do conteúdo (segunda revisão): "Yes, lock them" — depois que o evento sai de `SUGERIDO`, o trigger também recusa mudar tipo, datas, valor, trecho, contrato, documento e origem; o reabrir só vale a partir de `APROVADO` ou `REJEITADO`.
- 2026-12-20, histórico das decisões antigas: "Yes, backfill" — uma migração copia para `decisao_sugestao` as sugestões já aprovadas ou rejeitadas que ainda não têm histórico, com quem, quando, motivo e comentário gravados nelas (sem quem: "sem registro").
- 2026-12-20, obsoleta no histórico: "sim, grava a linha no histórico" — quando a sugestão vira `OBSOLETO`, entra em `decisao_sugestao` uma linha `OBSOLETAR`, decisor "sistema", comentário "o texto do documento mudou". As ações de sugestão ficam num tipo próprio (`AcaoSugestao`), separado das exceções.
- 2026-12-20, falha definitiva: "A opção A" — depois de 3 tentativas o documento fica com status de falha e parado; a aba "Sugestões da IA" mostra quantos documentos falharam e um botão "Tentar de novo" para o AUDITOR da regional. Texto sem informação útil não é falha: o documento fica extraído, com nenhum evento sugerido. Se o texto mudar na origem, o documento volta a ser pendente.

## O quê

### Fila de extração

- Tabela nova `extracao_documento`, uma linha por documento do GED com texto: hash SHA-256 do texto, status (`PENDENTE`, `PROCESSANDO`, `EXTRAIDO`, `FALHOU`), tentativas, último erro (só um código curto, nunca o texto), quantas sugestões entraram, quantas foram descartadas e por quê, modelo usado e data.
- A ingestão compara o hash: documento novo ou com texto diferente vira `PENDENTE` (e zera as tentativas); texto igual não muda nada. Rodar a ingestão de novo não gera custo de IA.
- Um processador dentro da API pega um `PENDENTE` por vez, marca `PROCESSANDO` de forma atômica (duas instâncias nunca pegam o mesmo) e extrai. Falha: espera 2 s antes da segunda tentativa e 4 s antes da terceira; se a terceira falhar, `FALHOU`. Um `PROCESSANDO` esquecido por queda da API volta a `PENDENTE` quando a API sobe.
- Exceções, saldo e vigência nunca esperam a fila.

### Extração

- `GEMINI_MODE=real`: chamada HTTP ao Gemini (`generateContent`), modelo em `GEMINI_MODEL` (padrão `gemini-3.5-flash-lite`), 30 s por tentativa, resposta em JSON com esquema fixo: lista de eventos com tipo (`SUSPENSAO`, `PRORROGACAO`, `ENCERRAMENTO_ANTECIPADO`, `ADITIVO_FINANCEIRO`), datas, valor e trecho literal. Antes de enviar, CPF, CNPJ, e-mail, CEP e telefone (inclusive com +55 ou com espaço no lugar do hífen) do texto viram `[CPF]`, `[CNPJ]`, `[E-MAIL]`, `[CEP]` e `[TELEFONE]`, como na minuta da trilhaB; a conferência do trecho usa esse mesmo texto mascarado.
- `GEMINI_MODE=mock`: leitor de padrões, um por tipo de evento, que devolve a mesma lista no mesmo formato. Documento sem padrão conhecido devolve lista vazia.
- Toda resposta passa pelas mesmas conferências, nesta ordem; a sugestão que falha numa delas é descartada e contada no documento:
  1. formato do esquema (resposta inteira fora do formato conta como falha da tentativa);
  2. datas válidas e em ordem (início não depois do fim);
  3. trecho literal presente no texto do documento, comparando sem diferença de espaços e quebras de linha;
  4. cada data e cada valor da sugestão escritos no próprio trecho;
  5. não repetir um evento que o contrato já tem (mesmo tipo, mesmas datas e mesmo valor, de qualquer origem, que não esteja rejeitado).
- Cada sugestão que passa entra em `evento_contratual` com origem `IA`, status `SUGERIDO`, o documento e a origem da extração (`mock: leitor de padrões` ou o nome do modelo).

### Decisão humana

- `GET /sugestoes?situacao=PENDENTE|DECIDIDA` (AUDITOR da regional e GESTOR; padrão `PENDENTE`): sugestões com status `SUGERIDO` ou já aprovadas/rejeitadas, com contrato, regional, tipo, datas, valor, trecho, arquivo e origem da extração.
- `POST /sugestoes/:id/decisao` (só AUDITOR da regional): `{ acao: APROVAR | REJEITAR | REABRIR, motivo?, comentario? }`. Reabrir só vale para aprovada ou rejeitada, exige comentário de 10 a 500 caracteres e não aceita motivo. Rejeitar exige motivo (`DATA_ERRADA`, `TIPO_ERRADO`, `NAO_E_EVENTO`, `TRECHO_NAO_SUSTENTA`, `OUTRO`); comentário opcional até 500 caracteres. Grava quem decidiu e quando. Aprovar refaz a auditoria do contrato na mesma chamada. Ação que não vale para o status atual responde 409; de outra regional, 404.
- `GET /sugestoes/:id/decisoes` (AUDITOR da regional e GESTOR): `{ id, cdRegional, status, decisoes }`, com as decisões e reaberturas do mais antigo ao mais novo; a regional vai junto para o BFF conferir (decisão de 2026-12-20, segunda revisão: "A returns the regional").
- `GET /extracao/falhas` (AUDITOR da regional e GESTOR): documentos com `FALHOU`, com contrato, arquivo, tentativas e código do erro.
- `POST /extracao/documentos/:idAnexo/tentar-de-novo` (só AUDITOR da regional): `FALHOU` volta a `PENDENTE` com tentativas zeradas; outro status responde 409.

### Seed

- O seed deixa de inserir eventos de IA prontos: os documentos de termo do C-006, C-007 e C-008 passam pela extração (mock no seed, para não depender de chave). As sugestões de encerramento do C-007 e do C-008 são aprovadas pelo próprio seed, como decisões humanas antigas, para manter os cenários de aceite; a suspensão do C-006 fica `SUGERIDO`.

### Logs e privacidade

- O log guarda só status HTTP, código do erro, id do documento e contagens; nunca texto do documento, trecho ou resposta do modelo.

## Casos de uso validados

| Caso | Entrada | Resultado esperado | Decisão |
|------|---------|--------------------|---------|
| Termo de suspensão | "Ficam suspensos os serviços de vigilância de 10/03/2026 a 20/03/2026" (C-006) | 1 sugestão `SUSPENSAO` 10/03 a 20/03, `SUGERIDO`, origem do mock | mock B |
| Ingestão repetida | mesmo texto, segunda ingestão | nenhuma extração nova | disparo A |
| Texto alterado na origem | termo do C-006 com outra data | documento volta a `PENDENTE` | disparo A |
| Texto sem informação útil | cláusula de foro do C-012 | `EXTRAIDO`, 0 sugestões | falha A |
| Trecho inventado | trecho que não está no texto | sugestão descartada, documento conta 1 descarte | trecho A |
| Data fora do trecho | trecho diz 20/03/2026, sugestão diz 20/04/2026 | sugestão descartada | conferência |
| Evento repetido | "acrescido de R$ 20.000,00 pelo aditivo financeiro nº 1" quando o contrato já tem esse aditivo estruturado | sugestão descartada | proposta |
| Gemini fora do ar | 3 falhas seguidas | `FALHOU`, aparece em `/extracao/falhas`; exceções seguem | falha A |
| Tentar de novo | auditor da regional, documento `FALHOU` | volta a `PENDENTE`; outro status 409 | falha A |
| Aprovar | suspensão do C-006 | `APROVADO`, auditoria refeita, E2 da fatura de 15/03 aparece | aprovar A |
| Rejeitar sem motivo | `REJEITAR` sem `motivo` | 400 | rejeição A |
| Rejeitar | motivo `DATA_ERRADA` | `REJEITADO`, nenhum cálculo muda | rejeição A |
| Decisão repetida | segunda decisão na mesma sugestão | 409 | proposta |
| Outra regional | auditor Sul em sugestão do Nordeste | 404 | onde aprovar A |
| Gestor | `POST` de decisão | 403 | onde aprovar A |

## Perguntas em aberto

- Nenhuma.


## Propostas da IA, não validadas

- Descartar sugestão que repete um evento que o contrato já tem. Sem isso, o mock e o Gemini sugeririam de novo o aditivo de R$ 20.000,00 que já vem estruturado da origem, e aprová-lo contaria o valor duas vezes no teto.
- ~~Decisão sobre sugestão é final: não há reabrir.~~ Substituída pela decisão de 2026-12-20 (reabrir).
- A ingestão roda a cada subida da API (ela é idempotente). Para ver a extração incremental: inserir um termo em `tb_anexos_ged` e reiniciar a `a-api`. O `POST /ingestao` chamado pelo Cloud Scheduler fica como está no ARCHITECTURE.md.
- O processador procura pendentes a cada 10 s e logo depois de cada ingestão.
- O texto enviado ao Gemini é mascarado como na minuta; o trecho guardado é o mascarado.

