# Plano — Spec 012

- `ingestao.service.ts`: depois dos anexos do GED, para cada contrato da origem fazer `upsert` do documento `OBS-<cd>` (tipo `OBS_JURIDICA`, arquivo `ds_obs_juridica`, upload = início do contrato, texto = observação ou nulo).
- A ingestão já chama `marcarPendentes` para documentos com texto novo; o documento da observação entra pelo mesmo caminho, sem mudar a extração.
- Testes de integração da tabela de aceite em `ingestao.service.int-spec.ts` e `extracao.service.int-spec.ts`, com o leitor de padrões (mock).
- README: a observação jurídica como fonte.
