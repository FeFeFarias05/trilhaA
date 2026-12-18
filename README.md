# trilhaA

API NestJS com Prisma e PostgreSQL.

## Configuração

```bash
cp .env.example .env
```

Não é preciso editar nada: com `GEMINI_MODE=mock` nenhuma chave é necessária (`GEMINI_API_KEY` pode ficar vazia).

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
