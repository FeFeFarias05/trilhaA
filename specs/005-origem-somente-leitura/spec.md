# Spec 005 — Origem somente leitura por permissão do banco

Status: aprovada.

## Por quê

A diretriz do desafio diz que as 5 tabelas de origem são a fonte primária imutável e não devem ser alteradas. Hoje isso vale só por convenção: o código nunca escreve nelas, mas a API conecta ao PostgreSQL como administrador, e o banco permitiria. Decisão da Fernanda (2026-12-20): a garantia deve ser por permissão do banco, não por convenção.

## O quê

- Dois papéis de banco, com credenciais separadas.
  - Administrador (o dono do esquema): usado só pela migração e pelo seed. Pode alterar a estrutura e inserir dados de origem.
  - Aplicação (`trilha_app`): usado pela API em execução. No esquema `origem` tem somente `SELECT`. No esquema `auditoria` tem `SELECT`, `INSERT`, `UPDATE` e `DELETE` e uso das sequências, e nenhuma permissão de alterar estrutura.
- A API usa a credencial da aplicação (`DATABASE_URL`). A migração e o seed usam a do administrador (`DATABASE_URL_ADMIN`).
- O papel da aplicação é criado e as permissões concedidas na subida do container, de forma idempotente, depois da migração; a senha vem de `APP_DB_PASSWORD`, nunca do código, e não é registrada em log.
- Um teste de integração prova que, conectada como `trilha_app`, qualquer `INSERT`, `UPDATE`, `DELETE` ou `TRUNCATE` numa tabela de origem é recusado pelo banco, e que a leitura da origem e a escrita em `auditoria` funcionam.

## Casos de uso

| Caso | Resultado |
|---|---|
| API lê a origem para ingerir | funciona |
| API escreve em `auditoria` (auditar, decidir) | funciona |
| Qualquer escrita na origem pela credencial da aplicação | o banco recusa (permissão negada) |
| `prisma migrate deploy` e seed | usam o administrador e funcionam |
| Subir o container duas vezes | permissões e papel idempotentes, sem erro |
| Seed rodando de novo | continua idempotente |

## Fora de escopo

Papel separado para o BFF (esquema `bff`), rotação de senhas, TLS entre serviços.

## Impacto na trilhaB

O compose da trilhaB passa a fornecer `APP_DB_PASSWORD` e `DATABASE_URL_ADMIN` à `a-api`; isso é feito na trilhaB logo após esta spec.
