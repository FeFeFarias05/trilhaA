# Spec 008 — Workspace do alerta: linha do tempo e cláusula literal

Status: aprovada.

## Por quê

O cockpit da trilhaB precisa, para cada alerta, da linha do tempo do contrato com a versão vigente na data do serviço (competência) e da cláusula que explica o alerta, ao lado da memória de cálculo. Hoje a API só lista exceções. O par desta spec na trilhaB é a spec 004.

## Decisões (todas da Fernanda, 2026-12-20)

- O workspace é uma página própria por alerta.
- A cláusula literal vem de uma regra fixa por código de exceção, sem IA, e o seed ganha cláusulas de preço, SLA, teto e prazo para todos os contratos.

## O quê

### Rota

`GET /excecoes/:id/workspace` (AUDITOR da regional e GESTOR; 404 para inexistente ou de outra regional, como na spec 007). Devolve:

- `excecao`: os mesmos campos de um item de `GET /excecoes`.
- `competencia`: data de execução do serviço do boletim do movimento, ou `null` se a fatura não tem boletim.
- `linhaDoTempo`:
  - `dtInicio` e `dtFimOriginal` do contrato;
  - `eventos`: todos os eventos do contrato (inclusive sugeridos e rejeitados), cada um com `tipo`, `origem`, `status`, `dtInicio`, `dtFim`, `valor` e `trechoLiteral`, ordenados por data (sem data por último);
  - `precos`: as versões de preço do item do boletim, com `vlUnitario`, `dtInicioVigencia`, `dtFimVigencia` e `nrAditivoOrigem`;
  - `vigenteNaCompetencia` (só quando há competência): `fimEfetivo`, `dataCorte`, `suspenso` (booleano), `idEventosAplicados` (eventos aprovados que valem na data) e `precoVigente` (a versão de preço da data, ou `null`). Usa as mesmas funções da auditoria (`avaliarVigencia`, `dataCorte`, `precoVigente`), para a tela mostrar exatamente o que a regra usou.
- `clausula`: `{ tipo, texto, nmArquivo }` ou `null`, e `semClausula`: o motivo quando é `null`.

### Regra da cláusula por código

| Código | Cláusula |
|--------|----------|
| E1 (preço) | Cláusula de preço cuja `nrAditivo` é a `nrAditivoOrigem` do preço vigente na competência (sem aditivo: a do contrato original). |
| E4 (SLA) | Cláusula de SLA do contrato. |
| E3 (saldo) | Cláusula de teto do contrato. |
| E2 e E8 (vigência) | Pelo motivo da memória de cálculo: `SUSPENSO` → trecho da suspensão aprovada que cobre a data; `APOS_CORTE` (E2) e E8 → trecho do encerramento; `APOS_FIM` e `ANTES_DO_INICIO` → cláusula de prazo. |
| E5, E6, E7 | `null`, com `semClausula` "regra operacional, sem cláusula contratual específica". |

Sem cláusula cadastrada para o caso: `null`, com `semClausula` "cláusula não encontrada".

### Modelo

- Nova tabela `clausula` no esquema `auditoria`: `cdContrato`, `tipo` (`PRECO`, `SLA`, `TETO`, `PRAZO`), `nrAditivo` (opcional), `texto` e `idAnexo` (documento de onde o texto foi copiado).
- O seed gera, para cada contrato, um documento GED de contrato cujo texto é a junção das cláusulas, e grava cada cláusula com o trecho literal desse documento. Num ambiente real, a cláusula viria da extração por IA aprovada por um humano; esse pipeline é outra spec.

### Privacidade

A rota devolve só números, datas, códigos e textos jurídicos do contrato. Os textos do seed não contêm dados pessoais; a regra da memória de cálculo vale também para as cláusulas do seed.

## Fora do escopo

Extração de cláusulas por IA, edição de cláusulas, linha do tempo de vários itens ao mesmo tempo.

## Aceite

- Teste de integração da rota para pelo menos: E1 do C-002 (cláusula do aditivo de reajuste e preço vigente certo), E2 do C-006 depois de aprovar a suspensão (trecho da suspensão, `suspenso = true`), E2 do C-007 (trecho do encerramento), E3 do C-009 (teto), E4 do C-003 (SLA), E5 do C-010 (`competencia` nula, sem cláusula, regra operacional).
- 404 para outra regional e id inexistente; GESTOR lê qualquer regional.
- Teste de que nenhuma cláusula do seed tem dado pessoal (mesmo verificador da memória de cálculo).
