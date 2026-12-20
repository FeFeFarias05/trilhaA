# Regras de auditoria (trilhaA) — Plano

Status: aprovado.

**Objetivo:** dado o seed de 12 contratos, a API ingere a origem, consolida vigência, preço e saldo, detecta as exceções E1 a E8 de forma determinística e as serve ordenadas por gravidade.

**Arquitetura:** funções puras para as regras (preço vigente, vigência, valor devido, detectores), que recebem dados já carregados e devolvem exceções com memória de cálculo. Serviços finos com Prisma carregam os dados, gravam e orquestram. O saldo é recalculado dentro de uma transação que trava a linha de `saldo_contrato`. As regras configuráveis por categoria vêm da tabela `categoria` e são resolvidas por nome em um mapa de estratégias.

**Stack:** a mesma da spec 000 (Node 22, NestJS 10, Prisma 6, PostgreSQL 16, Jest). Nenhuma dependência nova: dinheiro usa `Prisma.Decimal`.

**Spec:** `specs/001-regras-auditoria/spec.md` e `specs/001-regras-auditoria/seed.md`

## Restrições globais

- Dinheiro e percentuais só em `Prisma.Decimal` e `NUMERIC`, nunca `number`.
- Só o valor devido de cada item, depois do desconto de SLA, é arredondado: centavos, meio para cima. Nenhuma outra conta arredonda.
- Nenhuma regra de cálculo, saldo ou vigência chama IA.
- Estorno chega em valor positivo e é subtraído.
- Preço e vigência usam `dt_execucao_servico` do boletim. O saldo usa `dt_emissao_nf`.
- Gravidade fixa por tipo: ALTA para E2, E3, E7; MEDIA para E1, E4, E6, E8; BAIXA para E5.
- Meta de SLA, regra de desconto, regra de arredondamento e prazo residual vêm da categoria. Padrões: 98, `PROPORCIONAL`, `MEIO_PARA_CIMA`, 90 dias.
- Tabelas do esquema `origem` nunca são escritas pela aplicação, só pelo seed.
- TypeScript estrito, sem `any`, sem comentários no código. Commits `tipo: descrição`, sem co-author nem menção a IA.
- Trabalho na branch `feature/001-regras-auditoria`, mesclada em `develop` com `--no-ff` só depois da revisão.

## Modelo de dados (esquema `auditoria`)

Esquema `origem`: as 5 tabelas do desafio, colunas exatas, datas em texto `DD/MM/YYYY`.

| Modelo | Campos |
|---|---|
| `Categoria` | `cdCategoria` PK, `nmCategoria`, `slaMetaPct` Decimal, `regraDescontoSla` String, `regraArredondamento` String, `prazoResidualDias` Int |
| `Contrato` | `cdContrato` PK, `cdCategoria` FK, `cdRegional`, `dtInicio` Date, `dtFimOriginal` Date, `vlTetoInicial` Decimal |
| `DocumentoGed` | `idAnexo` PK, `cdContrato` FK, `tpDocumento`, `nmArquivo`, `dtUpload` Date, `conteudoTexto` |
| `EventoContratual` | `id` PK, `cdContrato` FK, `idAnexo` FK opcional, `tipo` enum (`ADITIVO_FINANCEIRO`, `PRORROGACAO`, `SUSPENSAO`, `ENCERRAMENTO_ANTECIPADO`), `dtInicio` Date opcional, `dtFim` Date opcional, `valor` Decimal opcional, `origem` enum (`ESTRUTURADA`, `IA`), `status` enum (`SUGERIDO`, `APROVADO`, `REJEITADO`), `aprovadoPor` opcional, `trechoLiteral` opcional |
| `PrecoLpu` | `idSeq` PK, `cdContrato` FK, `cdItemServico`, `vlUnitario` Decimal, `dtInicioVigencia` Date, `dtFimVigencia` Date opcional (resolvida), `nrAditivoOrigem` opcional |
| `Medicao` | `idBoletim` PK, `cdContrato` FK, `cdItemServico`, `dtExecucaoServico` Date, `dtAprovacaoCampo` Date, `qtdMedida` Decimal, `pctSlaAtingido` Decimal |
| `MovimentoFatura` | `id` PK, `nrDocMiro`, `linha` Int, `cdContrato` FK, `idBoletimRef` FK opcional, `tpMovimento` enum (`FATURA`, `ESTORNO`), `dtEmissaoNf` Date, `qtdFaturada` Decimal, `vlUnitarioCobrado` Decimal, `vlTotalMovimento` Decimal; único em (`nrDocMiro`, `linha`) |
| `SaldoContrato` | `cdContrato` PK e FK, `tetoTotal` Decimal, `consumido` Decimal, `versao` Int |
| `LancamentoSaldo` | `id` PK, `cdContrato` FK, `idMovimento` FK único, `valorAssinado` Decimal, `saldoApos` Decimal, `ordem` Int |
| `Excecao` | `id` PK, `cdContrato` FK, `idMovimento` FK, `codigo` enum E1..E8, `gravidade` enum, `sentido` enum opcional (`A_MAIOR`, `A_MENOR`), `valorCobrado`, `valorDevido`, `diferenca` Decimal opcionais, `status` enum (`ABERTA`, `APROVADA`, `REJEITADA`), `memoriaCalculo` Json; único em (`idMovimento`, `codigo`) |
| `DecisaoExcecao` | `id` PK, `idExcecao` FK, `decisor`, `decisao` enum, `motivo`, `dtDecisao` |

| `Pendencia` | `id` PK, `cdContrato` FK, `idMovimento` FK, `motivo` enum (`SEM_PRECO_VIGENTE`); único em (`idMovimento`, `motivo`) |

`MemoriaCalculo` é `{ regra: string; entradas: Record<string, string>; passos: string[]; resultado: string }`, com todo dinheiro como string decimal.

## Regras de detecção

Um movimento `FATURA` com `idBoletimRef` nulo só pode gerar E5 (E3 continua valendo pelo saldo). Movimento com boletim resolve o item e a data de execução.

- **E1:** `vlUnitarioCobrado` diferente do preço da LPU vigente em `dtExecucaoServico`. Sentido pelo sinal da diferença.
- **E4:** só quando `pctSlaAtingido` é menor que a meta. Valor devido = `qtdMedida` × preço vigente × (SLA ÷ meta), arredondado. Compara `vlTotalMovimento` com o valor devido, em qualquer diferença.
- **E7:** `qtdFaturada` maior que `qtdMedida`.
- **E5:** `idBoletimRef` nulo.
- **E2:** `dtExecucaoServico` depois do corte aprovado, dentro de uma suspensão aprovada, antes de `dtInicio`, ou depois do maior entre `dtFimOriginal` e o fim da prorrogação aprovada.
- **E8:** contrato com encerramento antecipado aprovado, execução até o corte, e `dtEmissaoNf` maior que corte + `prazoResidualDias`.
- **E3:** o saldo percorre os movimentos na ordem (`dtEmissaoNf`, `id`). FATURA soma, ESTORNO subtrai. Cada FATURA após a qual o consumido passa de `tetoTotal` (teto inicial mais aditivos aprovados) gera E3.
- **E6:** por (`cdContrato`, `nrDocMiro`): sem nenhuma FATURA, cada ESTORNO gera E6; com estornos somados maiores que as faturas somadas, cada ESTORNO do documento gera E6.

Movimento com boletim e sem preço vigente grava uma `Pendencia` (`SEM_PRECO_VIGENTE`) e nunca uma exceção; reauditar apaga as pendências que deixaram de valer. Só eventos com status `APROVADO` entram nas regras. Reauditar um contrato remove as exceções `ABERTA` que não foram redetectadas e preserva as já decididas.

## Estrutura de arquivos

- `prisma/schema.prisma`, `prisma/migrations/`: modelos acima, `multiSchema` com `origem` e `auditoria`.
- `src/dominio/data-origem.ts`, `dinheiro.ts`, `regras-categoria.ts`: funções puras.
- `src/ingestao/`: `ingestao.service.ts` (origem para auditoria).
- `src/vigencia/`: `vigencia.ts`, `preco.ts`: funções puras.
- `src/saldo/saldo.service.ts`: consolidação com trava.
- `src/excecoes/`: `tipos.ts`, `gravidade.ts`, `detectores/*.ts`, `auditoria.service.ts`, `excecoes.controller.ts`, `excecoes.module.ts`.
- `src/seed/`: dados dos 12 contratos e `main.ts`.
- `src/**/*.spec.ts`: unitários. `src/**/*.int-spec.ts`: integração, contra o PostgreSQL do compose.
- `jest.int.json`, scripts `test:int` e `seed`; `docker-compose.yml` publica o banco só em `127.0.0.1:5432`.

## Foco da revisão

1. Duas faturas simultâneas do mesmo contrato: nenhum estouro passa sem E3 e o saldo final bate com a soma.
2. Nota atrasada com emissão anterior a notas já lançadas: a ordem do saldo é refeita e as exceções E3 mudam de nota sem duplicar.
3. Preço com `dtFimVigencia` nulo e data de execução anterior ao primeiro preço: sem preço vigente, vira pendência clara, nunca preço errado ou erro 500.
4. Datas inválidas em `DD/MM/YYYY` (`31/02/2026`, `2026-03-10`, vazio): a ingestão recusa com a linha de origem na mensagem.
5. Reauditar duas vezes seguidas: mesmo resultado, sem exceções duplicadas, decisões preservadas.
