# trilhaA

API NestJS com Prisma e PostgreSQL.

## Configuração

```bash
cp .env.example .env
```

Com `GEMINI_MODE=mock` nenhuma chave da IA é necessária (`GEMINI_API_KEY` pode ficar vazia). É obrigatório trocar `JWT_SECRET` no `.env` por um segredo aleatório de 32 ou mais caracteres, o mesmo usado pelo BFF; sem isso a API não sobe:

```bash
openssl rand -hex 32
```

## Autenticação

Todas as rotas, exceto `GET /health`, exigem `Authorization: Bearer <jwt>` assinado com `JWT_SECRET` em HS256 (outros algoritmos são rejeitados). Claims esperadas:

- `sub`: identificador do usuário (texto não vazio).
- `exp`: expiração em segundos Unix (obrigatória).
- `papel`: `AUDITOR` ou `GESTOR`.
- `regional`: obrigatória e não vazia para `AUDITOR` (igual ao `cdRegional` dos contratos, por exemplo `Sul`); ignorada para `GESTOR`.

Token ausente, vencido, adulterado ou com claims inválidos responde 401; papel sem permissão responde 403.

- `AUDITOR` enxerga só a própria regional em `GET /excecoes` e `GET /pendencias`; enviar `cdRegional` responde 400. Só ele usa `POST /auditoria/:cdContrato`, e contrato de outra regional responde 404 (igual a contrato inexistente).
- `GESTOR` lê todas as regionais, com `cdRegional` como filtro opcional, e recebe 403 em `POST /auditoria/:cdContrato`.

Gerar um token de teste válido por 2 horas (lê `JWT_SECRET` do `.env`):

```bash
npm run token:teste -- AUDITOR Sul
npm run token:teste -- GESTOR
curl -H "Authorization: Bearer $(npm run -s token:teste -- AUDITOR Sul)" localhost:3001/excecoes
```

## Executar com Docker

```bash
docker compose up --build
```

Verificação: http://localhost:3001/health

Ao subir, a API aplica as migrações, roda o seed (`npm run seed`, só popula se a origem estiver vazia) e audita os contratos.

## Contratos do seed

Datas de 2026, regionais Sul, Nordeste e Sudeste. Detalhes em `specs/001-regras-auditoria/seed.md`.

- C-001 (LIMP, Sul): contrato limpo, de controle; nenhuma exceção.
- C-002 (LIMP, Sul): reajuste de R$ 10 para R$ 11 desde 01/05; serviço de abril cobrado a R$ 11 gera E1.
- C-003 (LIMP, Nordeste): SLA 93% contra meta 98%; três E4 (a maior, a menor e por 1 centavo).
- C-004 (ELET, Sudeste): SLA 96% em categoria de meta 95%; nenhuma exceção.
- C-005 (LIMP, Sul): prorrogado sem verba até 30/06; serviço de julho gera E2.
- C-006 (VIGI, Nordeste): suspensão de 10/03 a 20/03 só em texto livre, sugerida pela IA; E2 só depois de aprovada.
- C-007 (LIMP, Sudeste): encerramento antecipado em 30/06; residual de 10/07 válido, serviço de 05/07 gera E2.
- C-008 (VIGI, Sul): corte em 30/06 e prazo residual de 60 dias; nota de 15/12 gera E8.
- C-009 (ELET, Sul): teto de R$ 120.000; nota A (fevereiro, emitida em abril) estoura o saldo e gera E3.
- C-010 (LIMP, Nordeste): fatura sem boletim gera E5; 120 m² faturados para 100 m² medidos gera E7.
- C-011 (ELET, Nordeste): estornos; documentos 5002 e 5003 geram E6, 5001 não.
- C-012 (LIMP, Sudeste): aditivo de R$ 20.000 evita o E3; texto jurídico sem informação útil não gera evento.
- C-013 (LIMP, Sul): serviço de 05/01 com preço da LPU só a partir de 01/02; sem exceção e uma pendência SEM_PRECO_VIGENTE.

Listar as exceções, ordenadas por gravidade (ALTA, MEDIA, BAIXA). Cada item traz `cdRegional`, a regional do contrato:

```bash
curl -H "Authorization: Bearer $TOKEN" localhost:3001/excecoes
```

Listar as pendências (movimentos sem preço vigente, gravados na auditoria e que não geram exceção), ordenadas por contrato e movimento; aceita os mesmos filtros `cdContrato` e `cdRegional`. Cada item traz `cdRegional`, a regional do contrato:

```bash
curl -H "Authorization: Bearer $TOKEN" localhost:3001/pendencias
```

Reauditar um contrato:

```bash
curl -X POST -H "Authorization: Bearer $TOKEN" localhost:3001/auditoria/C-007
```

## Testes

```bash
npm test
```

Testes de integração (exigem o banco no ar: `docker compose up -d db`, com `DATABASE_URL` apontando para `localhost:5432`):

```bash
npm run test:int
```

Atenção:

- `npm run test:int` apaga todas as tabelas do banco para o qual `DATABASE_URL` aponta, inclusive os dados de demonstração do seed. Use um banco separado ou reinicie a api para repopular.
- `npm run seed` roda `dist/seed/main`, então exige `npm run build` antes.
- Troque `POSTGRES_PASSWORD` no `.env` antes de compartilhar a máquina ou a porta.
- A api escuta somente em localhost (`127.0.0.1:3001`).
- O `JWT_SECRET` do `.env` é lido só pelo processo; nunca o commite nem o registre em logs.

## Detectores por categoria

Os 8 detectores comuns (E1 a E8) rodam para todo contrato. Para uma categoria ter um detector extra, implemente `DetectorMovimento` (`tipo: 'MOVIMENTO'`, recebe `ContextoMovimento` e devolve uma exceção ou `null`) ou `DetectorContrato` (`tipo: 'CONTRATO'`, recebe `ContextoContrato` e devolve uma lista) e registre-o em `RegistroDetectores`, injetável a partir do `ExcecoesModule`:

```ts
registro.registrar('LIMPEZA', meuDetector);
```

`auditar` executa os comuns primeiro e, depois, os extras da categoria do contrato. O código da exceção devolvida precisa ser um `CodigoExcecao` existente (a gravidade vem de `GRAVIDADE_POR_CODIGO`).

## Hooks do git

```bash
git config core.hooksPath .githooks
```
