# 000 — Ambiente (trilhaA)

Status: rascunho, aguardando aprovação da Fernanda.

## Por quê

Ter um ambiente reproduzível antes de qualquer regra de negócio. A trilhaB constrói esta API pelo compose dela, então o repositório precisa subir sozinho com um único comando.

## Objetivo

`docker compose up` sobe API NestJS e PostgreSQL, a rota de saúde responde, e `npm test` roda no Jest.

## Escopo

- Esqueleto NestJS com TypeScript estrito.
- `Dockerfile` da API (build em múltiplos estágios, usuário sem privilégio).
- `docker-compose.yml` com `api` e `db` (PostgreSQL), com healthcheck no banco e a API esperando o banco ficar saudável.
- `.env.example` com `DATABASE_URL`, `PORT`, `GEMINI_MODE` (`mock` ou `real`), `GEMINI_API_KEY` e `JWT_SECRET`. `.env` real nunca é versionado.
- Rota `GET /health` que confere a conexão com o banco.
- Jest configurado com um teste da rota de saúde.
- Validação global de entrada (`ValidationPipe` com whitelist).
- `README.md` com os comandos de execução.

## Fora do escopo

Tabelas, seed, regras de negócio, motor por categoria, pipeline de IA e autenticação. Isso vem nas specs 001 em diante.

## Escolhas propostas pela IA (a Fernanda confirma ou troca)

| Tema | Proposta | Motivo |
|------|----------|--------|
| Node | 22 LTS | versão estável e suportada |
| Gerenciador de pacotes | npm | menos ferramentas para o avaliador instalar |
| Acesso ao banco e migrations | a decidir | ver pergunta abaixo |
| Porta da API | 3001 | deixa 3000 para o Next.js na trilhaB |

## Decisão em aberto

Acesso ao banco e migrations. Como as tabelas de origem são somente leitura e a camada própria precisa de histórico auditável e transações com bloqueio, as opções são:
1. **TypeORM:** integração nativa com NestJS, migrations incluídas; transações e bloqueio funcionam, mas o SQL gerado é menos transparente.
2. **Prisma:** tipagem forte e migrations simples; bloqueio de linha e controle fino de transação exigem SQL cru.
3. **Kysely + migrations próprias:** SQL explícito e tipado, ideal para controle de saldo e concorrência; mais código manual.

## Critérios de pronto

- `docker compose up --build` em máquina limpa sobe tudo sem passos extras além de copiar `.env.example` para `.env`.
- `GET /health` retorna 200 com o banco conectado e falha com 503 se o banco cair.
- `npm test` passa.
- Revisão dos agentes `code-reviewer` e `security-privacy-reviewer` feita.
