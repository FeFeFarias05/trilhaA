# ARCHITECTURE

Plataforma de auditoria contratual: cruza faturas SAP e medições de campo com o contrato vigente na data de execução do serviço. Este documento cobre a trilhaA (API NestJS + PostgreSQL); o cockpit e o BFF ficam na trilhaB.

## 1. Visão geral

```mermaid
flowchart LR
  U[Auditor] --> W[Cockpit Next.js]
  W --> B[BFF NestJS]
  B -->|JWT do usuário| A[API trilhaA]
  A --> DB[(PostgreSQL)]
  A -.->|só sugere| G[Gemini]
```

**Estado.** Já implementados: ingestão, vigência, saldo, os 8 detectores, a Strategy por categoria, o JWT, o papel de banco somente leitura e o pipeline de extração (hash, fila com tentativas, conferências da resposta, `GEMINI_MODE` e aprovação humana). Localmente, a fila é uma tabela processada dentro da API, no lugar do Cloud Tasks. A topologia no GCP continua sendo desenho; hoje tudo roda em `docker compose`.

Princípios:

- **Cálculo determinístico.** Vigência, preço, desconto de SLA e saldo são calculados só com SQL e `Decimal`. A IA nunca entra nessa conta.
- **IA sugere, humano decide.** Tudo o que vem do Gemini entra como `SUGERIDO` e só passa a valer depois que um auditor aprova.
- **Origem intocável.** As 5 tabelas de origem ficam no esquema `origem`, que a API lê com um papel de banco sem permissão de escrita (spec 005).
- **Isolamento por regional.** O JWT carrega a regional do usuário. A API filtra por ela e o BFF confere de novo cada item devolvido.

## 2. Topologia no GCP

```mermaid
flowchart LR
  subgraph Público
    LB[HTTPS Load Balancer + Cloud Armor]
  end
  subgraph Cloud Run
    WEB[web Next.js]
    BFF[bff NestJS]
    API[api trilhaA]
  end
  SCH[Cloud Scheduler] -->|a cada hora| API
  API -->|1 tarefa por documento| CT[Cloud Tasks]
  CT -->|retry com backoff| API
  API --> VX[Vertex AI Gemini]
  API --> SQL[(Cloud SQL PostgreSQL)]
  BFF --> SQL
  LB --> WEB --> BFF --> API
  SM[Secret Manager] -.-> BFF & API
```

| Peça | Escolha | Por quê |
|------|---------|---------|
| Execução | **Cloud Run** (web, bff, api) | Usa o mesmo `Dockerfile` do compose e não cobra por instância parada. O BFF e a API ficam com ingresso interno; só o web é público. |
| Banco | **Cloud SQL PostgreSQL** com IP privado | É o mesmo motor do ambiente local. Tem backup automático e recuperação para um ponto no tempo. |
| Segredos | **Secret Manager** | `JWT_SECRET` e as senhas dos papéis de banco. Nada disso fica em variável no código ou na imagem. |
| Ingestão | **Cloud Scheduler** chama `POST /ingestao` de hora em hora | Ingestão incremental: um `upsert` idempotente por chave natural da origem. |
| Extração por IA | **Cloud Tasks** + **Vertex AI Gemini** | Uma tarefa por documento novo. A fila limita a vazão (ex.: 5 por segundo), tenta de novo com espera crescente e manda para uma fila de falhas depois de 5 tentativas. |
| Região | `southamerica-east1` (São Paulo) | Dados contratuais ficam no Brasil (LGPD) e a latência para os usuários é menor. |
| Observabilidade | Cloud Logging + Error Reporting | Logs estruturados, sem dados pessoais. Alertas para erro 5xx e para a fila de falhas do Cloud Tasks. |

**Resiliência com a IA.** O Gemini fica fora do caminho crítico: se ele estiver fora do ar ou lento, exceções, saldo e vigência continuam saindo normalmente, e só os eventos extraídos de texto esperam na fila. A resposta do modelo é lida com esquema JSON fixo e passa pelas conferências determinísticas antes de virar sugestão; o que não passa é descartado e contado. Com `GEMINI_MODE=mock`, a API usa um leitor de padrões de texto, para rodar e testar sem chave.

**Qual Gemini.** Localmente, o modo real chama a API do Google AI Studio com chave (`GEMINI_API_KEY`), para que qualquer pessoa rode a demonstração só com uma chave. No plano gratuito do AI Studio, o Google pode usar o conteúdo enviado para melhorar os produtos dele; por isso o plano gratuito serve só para os contratos fictícios do seed. Com dados reais, a extração usa a Vertex AI (dados fora do treino e região `southamerica-east1`) ou, no mínimo, o AI Studio com cobrança ativa. Em qualquer caso, CPF, CNPJ, e-mail, CEP e telefone são mascarados antes do envio. Logradouros e nomes depois de marcadores ("assinado por", "Sr.", "fiscal" etc.) também, por heurística; nome sem marcador passa, e o próximo passo seria um reconhecedor de entidades (NER) ou o Cloud DLP.

**Retenção.** Trechos literais, sugestões (inclusive rejeitadas e obsoletas), decisões e comentários são trilha de auditoria: ficam enquanto o contrato puder ser auditado. Proposta: 5 anos depois do fim do contrato, prazo a confirmar com o jurídico. Depois disso, apagam-se os textos livres (trecho e comentário) e ficam só números, datas, códigos e quem decidiu. A limpeza automática ainda não existe. Quando existir, roda como tarefa separada da API (no GCP, um Cloud Run Job agendado), com um papel de banco próprio que só pode apagar o texto do trecho e do comentário depois do prazo e registra o que apagou; a API continua sem poder alterar o histórico.

## 3. DER: modelagem própria vs. tabelas de origem

```mermaid
erDiagram
  CATEGORIA ||--o{ CONTRATO : classifica
  CONTRATO ||--o{ EVENTO_CONTRATUAL : evolui
  CONTRATO ||--o{ PRECO_LPU : precifica
  CONTRATO ||--o{ MEDICAO : mede
  CONTRATO ||--o{ MOVIMENTO_FATURA : fatura
  CONTRATO ||--o| SALDO_CONTRATO : controla
  CONTRATO ||--o{ DOCUMENTO_GED : anexa
  DOCUMENTO_GED ||--o{ EVENTO_CONTRATUAL : origina
  MEDICAO ||--o{ MOVIMENTO_FATURA : referencia
  MOVIMENTO_FATURA ||--o| LANCAMENTO_SALDO : lanca
  MOVIMENTO_FATURA ||--o{ EXCECAO : gera
  MOVIMENTO_FATURA ||--o{ PENDENCIA : gera
  EXCECAO ||--o{ DECISAO_EXCECAO : recebe
```

O esquema `origem` guarda as 5 tabelas como vieram, sem alteração. O esquema `auditoria` guarda a modelagem própria, montada pela ingestão:

| Origem | Problema na origem | Modelagem própria |
|--------|--------------------|-------------------|
| `tb_contratos_mestre` | Datas em texto `DD/MM/YYYY`; aditivos em colunas fixas (`vl_aditivo_1`, `vl_aditivo_2`); prorrogação sobrescrita; suspensão e corte só em texto livre (`ds_obs_juridica`) | `contrato` com datas `date`. Cada aditivo, prorrogação, suspensão e encerramento vira uma linha em `evento_contratual`, com `origem` (`ESTRUTURADA` ou `IA`), `status` (`SUGERIDO`, `APROVADO`, `REJEITADO`), quem aprovou e o `trecho_literal` da cláusula. |
| `tb_itens_lpu_origem` | Sem chave estrangeira; `dt_fim_vigencia` pode ficar nula depois de um reajuste | `preco_lpu`. O preço vigente é resolvido pela data de execução do serviço: entre as vigências que cobrem a data, vale a de início mais recente. |
| `tb_medicoes_campo` | Execução e aprovação em datas separadas; SLA bruto | `medicao`. A data de execução é a competência. O desconto de SLA é aplicado pela regra da categoria. |
| `tb_faturas_sap` | Várias linhas no mesmo `nr_doc_miro`; boletim pode vir nulo; estorno em valor positivo | `movimento_fatura`, com chave única (`nr_doc_miro`, `linha`). O estorno vira `lancamento_saldo` com sinal negativo. Fatura sem boletim gera a exceção E5; fatura sem preço vigente vira pendência. Nenhum dos dois trava a ingestão. |
| `tb_anexos_ged` | Texto sem hash e sem estrutura | `documento_ged`. É a entrada do pipeline do Gemini, que propõe eventos com a cláusula literal. |

**Saldo consistente sob concorrência.** `saldo_contrato` tem uma coluna `versao`. Cada recálculo trava a linha do contrato (`SELECT … FOR UPDATE`) dentro de uma transação e grava os lançamentos em ordem, com o saldo após cada um. Chamadas paralelas para o mesmo contrato são processadas uma depois da outra; contratos diferentes não esperam um pelo outro.

**Decisão humana auditável.** `decisao_excecao` registra quem decidiu, o que decidiu, o motivo e quando. A exceção muda de `ABERTA` para `APROVADA` ou `REJEITADA`, mas o histórico de decisões nunca é apagado.

## 4. Estimativa FinOps

Premissas (ordem de grandeza, preços de lista aproximados, a conferir na calculadora do GCP antes de usar):

- 5.000 contratos ativos, 3 documentos por contrato na carga inicial, 2 documentos novos por contrato por ano.
- 8.000 tokens de entrada e 500 de saída por documento extraído.
- 50 auditores, 20 perguntas por dia ao assistente Q&A, 22 dias por mês, 4.000 tokens de entrada e 300 de saída por pergunta.
- Gemini Flash a cerca de US$ 0,30 por milhão de tokens de entrada e US$ 2,50 por milhão de saída.

| Item | Conta | Custo por mês |
|------|-------|---------------|
| Extração, carga inicial (uma vez) | 15.000 docs × 8.000 = 120 M entrada + 7,5 M saída | cerca de US$ 55, uma vez |
| Extração incremental | cerca de 850 docs × 8.000 = 6,8 M entrada + 0,4 M saída | cerca de US$ 3 |
| Assistente Q&A | 22.000 perguntas × 4.000 = 88 M entrada + 6,6 M saída | cerca de US$ 43 |
| Cloud SQL | 2 vCPU, 8 GB, alta disponibilidade, 100 GB | cerca de US$ 200 |
| Cloud Run (3 serviços) | Escala a zero; uso de horário comercial | cerca de US$ 20 a 60 |
| Scheduler, Tasks, Secret Manager, Logging | Dentro ou perto da cota gratuita | menos de US$ 10 |
| **Total recorrente** | | **cerca de US$ 280 a 320** |

O que o banco consome é o maior custo; a IA fica abaixo de 20% do total. Alavancas:

- **Não extrair duas vezes.** O pipeline grava um hash do texto de cada documento e só cria a tarefa se o hash for novo. Reprocessar a origem inteira não gera custo de IA.
- **Teto de vazão e de gasto.** O limite da fila do Cloud Tasks e um alerta de orçamento (Cloud Billing Budget) a 50%, 90% e 100% do valor previsto.
- **Modelo menor por padrão.** Flash para extração e Q&A; modelo maior só se a taxa de rejeição humana das sugestões passar de um limite medido.
- **Escala a zero** do Cloud Run fora do horário comercial; mínimo de 1 instância só no web, se a espera de 1 a 3 s da partida a frio incomodar.
- **Ambiente de homologação** com Cloud SQL sem alta disponibilidade e `GEMINI_MODE=mock`, o que custa menos de US$ 40 por mês.

## 5. Escala multi-categoria

O desafio fala em centenas de categorias. O núcleo (ingestão, vigência, saldo e os 8 detectores comuns) não sabe nada de categoria específica. O que muda por categoria fica em dois lugares:

1. **Parâmetros na tabela `categoria`.** Meta de SLA, regra de desconto de SLA, regra de arredondamento e prazo para faturamento residual. Uma categoria nova com regras padrão é só uma linha nessa tabela, sem deploy. As regras nomeadas (`PROPORCIONAL`, `MEIO_PARA_CIMA`) ficam num mapa fechado, e um nome desconhecido falha na hora em vez de calcular errado.
2. **Detectores extras por categoria (Strategy, spec 002).** Todo detector segue a mesma interface. O `RegistroDetectores` devolve os 8 comuns mais os extras registrados para aquela categoria. Uma regra exclusiva de uma categoria é uma função nova registrada, sem mexer no núcleo nem nas outras categorias.

Para volume, cada contrato é auditado de forma independente: a auditoria pode ser dividida por contrato ou por categoria entre várias instâncias do Cloud Run, e a trava de saldo é por contrato, não global. O próximo passo para volume são índices por (`cd_contrato`, data) em preços, medições e movimentos, para a resolução temporal continuar rápida quando o número de contratos crescer.
