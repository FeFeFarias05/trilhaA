# trilhaA

API NestJS com Prisma e PostgreSQL.

## Passo a passo (rodar só a trilhaA)

A trilhaA funciona sozinha. A trilhaB, que traz o cockpit, depende dela: para ver a interface, siga o README da [trilhaB](https://github.com/FeFeFarias05/trilhaB) (os dois repositórios lado a lado).

**Antes de começar:** Git, Docker com Compose v2 e `openssl`. A porta 3001 precisa estar livre. O repositório é privado. Para gerar o token de teste mais abaixo (`npm run token:test`) é preciso também Node 20.6 ou mais; sem Node, pule esse passo, pois subir e conferir o `/health` só exigem Docker.

```bash
git clone https://github.com/FeFeFarias05/trilhaA.git
cd trilhaA
cp .env.example .env
```

No `.env`, preencha os segredos sem exibi-los (o arquivo `.env` não vem no repositório):

```bash
sed -i.bak "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env
sed -i.bak "s/^APP_DB_PASSWORD=.*/APP_DB_PASSWORD=$(openssl rand -hex 16)/" .env && rm .env.bak
```

Para rodar os testes de integração no seu computador, troque também a senha em `DATABASE_URL` pelo mesmo valor de `APP_DB_PASSWORD`; para subir pelo Docker isso não é necessário. Escolha o modo da IA:

- `GEMINI_MODE=mock` (padrão): sem chave, usa um leitor de padrões no lugar do Gemini. Resultado repetível.
- `GEMINI_MODE=real` e `GEMINI_API_KEY=<sua chave>`: chama o Gemini (chave do Google AI Studio, só no `.env`). O plano gratuito pode usar o conteúdo para treino; o seed é fictício.

Suba e confira:

```bash
docker compose up --build
curl http://localhost:3001/health
```

Todas as rotas, exceto `/health`, exigem um token. Para gerar um de teste e listar as exceções do gestor:

```bash
curl -H "Authorization: Bearer $(npm run -s token:test -- MANAGER)" localhost:3001/exceptions
```

Detalhes dos papéis, rotas e do seed em [`docs-api.md`](docs-api.md). Para testes automatizados: `npm test` (unitários) e `npm run test:int` (integração, precisa do banco no ar: `docker compose up -d db`).

## Mais documentação

Tudo o que não é necessário para rodar e testar está em [`docs-api.md`](docs-api.md): configuração, papéis do banco, autenticação, execução com Docker, contratos do seed, testes, detectores por categoria, decisão humana, workspace do alerta, extração de eventos com IA e hooks do git. A arquitetura está em [`ARCHITECTURE.md`](ARCHITECTURE.md) e o uso de IA em [`PROMPTS.md`](PROMPTS.md).
