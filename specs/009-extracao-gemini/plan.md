# Plano 009 — Extração de eventos com Gemini

- **Modelo:** tabela `extracao_documento` (hash, status, tentativas, erro, contagens, modelo) e, em `evento_contratual`, `origem_extracao`, `decidido_por` (renomeia `aprovado_por`), `motivo_rejeicao`, `comentario_decisao` e `dt_decisao`. O papel `trilha_app` já recebe acesso por privilégio padrão do schema.
- **`src/extracao`:**
  - `mascarar.ts` (o mesmo da trilhaB);
  - `leitor-de-padroes.ts` (mock);
  - `gemini.ts` (`generateContent` com esquema JSON);
  - `conferir.ts`, com as cinco conferências como função pura;
  - `extracao.service.ts`, com estas operações:
    - `marcarPendentes(tx)`, chamado pela ingestão;
    - `processarPendentes()`, que reserva um documento por vez com `updateMany` de `PENDENTE` para `PROCESSANDO` e tenta até 3 vezes com espera de 2 s e 4 s;
    - `tentarDeNovo`;
    - `liberarPresos()`, para documentos parados em `PROCESSANDO`.
  - `extracao.worker.ts`: um intervalo de 10 s ao subir a API.
- **`src/sugestoes`:** service e rotas `GET /sugestoes`, `POST /sugestoes/:id/decisao`, `GET /extracao/falhas` e `POST /extracao/documentos/:idAnexo/tentar-de-novo`. A decisão usa a trava por contrato e `updateMany WHERE status = SUGERIDO`; aprovar chama `AuditoriaService.auditar` depois do commit.
- **Seed:**
  - deixa de inserir eventos de IA;
  - ingere, extrai com o mock e aprova os encerramentos do C-007 e do C-008 como `seed`;
  - nas subidas seguintes, só ingere, e a API extrai o que estiver pendente.
- **Configuração:** `GEMINI_MODEL` na trilhaA e no compose da trilhaB.
