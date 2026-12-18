# trilhaA

API NestJS com Prisma e PostgreSQL.

## Configuração

```bash
cp .env.example .env
```

Edite o `.env` e preencha `JWT_SECRET`; a stack não sobe enquanto ele estiver vazio. Com `GEMINI_MODE=mock` não é necessária nenhuma chave (`GEMINI_API_KEY` pode ficar vazia).

## Executar com Docker

```bash
docker compose up --build
```

Verificação: http://localhost:3001/health

## Testes

```bash
npm test
```

## Hooks do git

```bash
git config core.hooksPath .githooks
```
