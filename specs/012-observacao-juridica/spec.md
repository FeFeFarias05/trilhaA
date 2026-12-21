# Spec 012 — Observação jurídica como fonte da extração

Status: aprovada em 2026-12-20 ("Approve both").

## Por quê

O PDF diz que "cláusulas de suspensão e datas de corte de encerramento" ficam registradas em `ds_obs_juridica` (`tb_contratos_mestre`). Hoje essa coluna não é lida: a extração com IA só lê os documentos do GED. Uma suspensão escrita só na observação jurídica seria ignorada.

## O quê

- Na ingestão, cada contrato com `ds_obs_juridica` preenchida vira um documento próprio na camada de auditoria (não na origem): `id_anexo = OBS-<cd_contrato>`, `tp_documento = OBS_JURIDICA`, `nm_arquivo = ds_obs_juridica`, data de upload igual à data de início do contrato, texto igual ao da coluna.
- A partir daí ele segue o mesmo caminho dos documentos do GED: fila por hash, mascaramento, as seis conferências, sugestão com trecho literal e aprovação humana. Nada entra no cálculo sem aprovação.
- Se a observação mudar, o hash muda e o documento volta para a fila; sugestões pendentes dele ficam obsoletas, como nos anexos.
- Se a observação ficar vazia, o documento fica sem texto e não é extraído; as sugestões dele ainda pendentes ficam OBSOLETO, com linha no histórico, como quando o texto muda. Aprovadas e rejeitadas não mudam.
- O prefixo `OBS-` é reservado: um anexo do GED com esse prefixo faz a ingestão falhar citando o id.
- Na fila, anexos do GED são extraídos antes da observação do mesmo lote, então a origem de um evento repetido é sempre o anexo.
- Evento repetido (a mesma suspensão no GED e na observação, ou uma prorrogação que já veio de `dt_prorrogacao_fim`) é descartado pela conferência REPETIDO.
- Na tela, a origem aparece como `ds_obs_juridica`.

## Fora do escopo

- Alterar a tabela de origem.
- Juntar observação e anexo num documento só.

## Aceite (cada linha vira teste)

| Caso | Resultado |
|---|---|
| Contrato com observação | documento `OBS-<cd>` criado com o texto e na fila |
| Contrato sem observação | nenhum documento `OBS-` |
| Suspensão só na observação | vira sugestão com trecho literal e `nm_arquivo` `ds_obs_juridica` |
| Mesma suspensão no GED e na observação | só uma sugestão (a outra é REPETIDO) |
| Prorrogação na observação igual a `dt_prorrogacao_fim` | descartada como REPETIDO |
| Observação alterada e reingerida | volta para a fila; sugestão pendente dela fica OBSOLETO com linha no histórico |
| Rodar a ingestão de novo sem mudança | nada muda |
| Observação apagada | sugestão pendente dela fica OBSOLETO; extração do documento some |
| Anexo do GED com id `OBS-...` | ingestão falha citando o id |
