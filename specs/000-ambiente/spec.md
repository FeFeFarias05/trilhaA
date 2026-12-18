# 000 — Ambiente (trilhaA)

Status: aprovada pela Fernanda.

## Por quê

Ter um ambiente reproduzível antes de qualquer regra de negócio. A trilhaB constrói esta API pelo compose dela, então o repositório precisa subir sozinho com um único comando.

## Objetivo

`docker compose up` sobe API NestJS e PostgreSQL, a rota de saúde responde, e `npm test` roda no Jest.

## Escopo

- Esqueleto NestJS com TypeScript estrito.
- `Dockerfile` da API (build em múltiplos estágios, usuário sem privilégio).
- `docker-compose.yml` com `api` e `db` (PostgreSQL), com healthcheck no banco e a API esperando o banco ficar saudável.
- Prisma com `schema.prisma`, cliente gerado e migrations executadas na subida do compose.
- `.env.example` com `DATABASE_URL`, `PORT`, `GEMINI_MODE` (`mock` ou `real`), `GEMINI_API_KEY`. `.env` real nunca é versionado.
- Rota `GET /health` que confere a conexão com o banco.
- Jest configurado com um teste da rota de saúde.
- Validação global de entrada (`ValidationPipe` com whitelist).
- `README.md` com os comandos de execução.

## Fora do escopo

Tabelas, seed, regras de negócio, motor por categoria, pipeline de IA e autenticação. Isso vem nas specs 001 em diante.

A variável `JWT_SECRET` (mínimo de 32 caracteres) volta na spec de autenticação.

## Escolhas propostas pela IA (a Fernanda confirma ou troca)

| Tema | Proposta | Motivo |
|------|----------|--------|
| Node | 22 LTS | versão estável e suportada |
| Gerenciador de pacotes | npm | menos ferramentas para o avaliador instalar |
| Acesso ao banco e migrations | Prisma (decisão da Fernanda) | tipagem forte e migrations simples |
| Porta da API | 3001 | deixa 3000 para o Next.js na trilhaB |

## Decisão da Fernanda

Acesso ao banco e migrations com **Prisma**.

Consequência a lembrar nas specs de saldo: bloqueio de linha (`SELECT ... FOR UPDATE`) e controle fino de transação serão feitos com `$transaction` e `$queryRaw`, pois o Prisma não expõe isso de forma nativa. As tabelas de origem somente leitura entram no schema como modelos separados, sem migrations que as alterem.

## Critérios de pronto

- `docker compose up --build` em máquina limpa sobe tudo sem passos extras além de copiar `.env.example` para `.env`.
- `GET /health` retorna 200 com o banco conectado e falha com 503 se o banco cair.
- `npm test` passa.
- Revisão dos agentes `code-reviewer` e `security-privacy-reviewer` feita.
