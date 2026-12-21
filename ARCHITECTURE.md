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

**Estado.** Tudo abaixo está implementado e roda em `docker compose`; a topologia no GCP é desenho. Localmente, a fila de extração é uma tabela processada dentro da API, no lugar do Cloud Tasks.

Princípios:

- **Cálculo determinístico.** Vigência, preço, desconto de SLA e saldo são calculados só com SQL e `Decimal`. A IA nunca entra nessa conta.
- **IA sugere, humano decide.** Tudo o que vem do Gemini entra como `SUGGESTED` e só passa a valer depois que um auditor aprova.
- **Origem intocável.** As 5 tabelas de origem ficam no esquema `origem`, que a API lê com um papel de banco sem permissão de escrita (spec 005).
- **Isolamento por regional.** O JWT carrega a regional; a API filtra por ela e o BFF confere de novo.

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
| Execução | **Cloud Run** (web, bff, api) | Mesmo `Dockerfile` do compose; não cobra parado. BFF e API com ingresso interno; só o web é público. |
| Banco | **Cloud SQL PostgreSQL**, IP privado | Mesmo motor do local, com backup e recuperação para um ponto no tempo. |
| Segredos | **Secret Manager** | `JWT_SECRET` e senhas dos papéis de banco, nunca na imagem. |
| Ingestão | **Cloud Scheduler** → `POST /ingestion` de hora em hora | `upsert` idempotente por chave natural da origem. |
| Extração por IA | **Cloud Tasks** + **Vertex AI Gemini** | Uma tarefa por documento novo; limite de vazão, novas tentativas com espera crescente e fila de falhas. |
| Região | `southamerica-east1` | Dados no Brasil (LGPD) e menor latência. |
| Observabilidade | Cloud Logging + Error Reporting | Logs estruturados sem dados pessoais; alertas de 5xx e da fila de falhas. |

**Resiliência com a IA.** O Gemini fica fora do caminho crítico: fora do ar ou lento, exceções, saldo e vigência continuam saindo, e só a extração espera na fila. A resposta tem esquema JSON fixo e passa por conferências determinísticas; o que falha é descartado e contado. `GEMINI_MODE=mock` usa um leitor de padrões, sem chave.

**Qual Gemini.** Localmente, o modo real usa o Google AI Studio com chave (`GEMINI_API_KEY`). O plano gratuito pode usar o conteúdo para treino, então serve só para os contratos fictícios do seed; com dados reais, Vertex AI em `southamerica-east1` ou AI Studio pago. Antes do envio são mascarados CPF, CNPJ, e-mail, CEP, telefone e, por heurística, logradouros e nomes após marcadores ("assinado por", "Sr.", "fiscal"); nome sem marcador passa, e o próximo passo seria NER ou Cloud DLP.

**Retenção.** Trechos, sugestões, decisões e comentários são trilha de auditoria. Proposta, a confirmar com o jurídico: 5 anos após o fim do contrato; depois, apagam-se os textos livres e ficam números, datas, códigos e quem decidiu. A limpeza ainda não existe; será um Cloud Run Job agendado com papel de banco próprio, que só apaga esses textos e registra o que apagou. A API continua sem poder alterar o histórico.

## 3. DER: modelagem própria vs. tabelas de origem

```mermaid
erDiagram
  CATEGORY ||--o{ CONTRACT : classifica
  CONTRACT ||--o{ CONTRACT_EVENT : evolui
  CONTRACT ||--o{ LPU_PRICE : precifica
  CONTRACT ||--o{ MEASUREMENT : mede
  CONTRACT ||--o{ INVOICE_MOVEMENT : fatura
  CONTRACT ||--o| CONTRACT_BALANCE : controla
  CONTRACT ||--o{ GED_DOCUMENT : anexa
  GED_DOCUMENT ||--o{ CONTRACT_EVENT : origina
  MEASUREMENT ||--o{ INVOICE_MOVEMENT : referencia
  INVOICE_MOVEMENT ||--o| BALANCE_ENTRY : lanca
  INVOICE_MOVEMENT ||--o{ EXCEPTION : gera
  INVOICE_MOVEMENT ||--o{ PENDING_ITEM : gera
  EXCEPTION ||--o{ EXCEPTION_DECISION : recebe
```

O esquema `origem` guarda as 5 tabelas como vieram, sem alteração. O esquema `audit` guarda a modelagem própria, montada pela ingestão:

| Origem | Problema na origem | Modelagem própria |
|--------|--------------------|-------------------|
| `tb_contratos_mestre` | Datas em texto `DD/MM/YYYY`; aditivos em colunas fixas; prorrogação sobrescrita; suspensão e corte só em texto livre (`ds_obs_juridica`) | `contract` com datas `date`. Aditivos e prorrogação viram linhas `STRUCTURED` em `contract_event`. `ds_obs_juridica` vira o documento `OBS-<cd>` e passa pela extração com IA; suspensão e encerramento entram como `SUGGESTED`, com `literal_excerpt`, até um auditor aprovar. |
| `tb_itens_lpu_origem` | Sem chave estrangeira; `dt_fim_vigencia` pode ficar nula depois de um reajuste | `lpu_price`. O preço vigente é resolvido pela data de execução do serviço: entre as vigências que cobrem a data, vale a de início mais recente. |
| `tb_medicoes_campo` | Execução e aprovação em datas separadas; SLA bruto | `measurement`. A data de execução é a competência. O desconto de SLA é aplicado pela regra da categoria. |
| `tb_faturas_sap` | Várias linhas no mesmo `nr_doc_miro`; boletim pode vir nulo; estorno em valor positivo | `invoice_movement`, com chave única (`miro_doc_number`, `line`). O estorno vira `balance_entry` com sinal negativo. Fatura sem boletim gera a exceção E5; fatura sem preço vigente vira pendência. Nenhum dos dois trava a ingestão. |
| `tb_anexos_ged` | Texto sem hash e sem estrutura | `ged_document` + `document_extraction` (hash SHA-256 e estado da fila). Entrada do Gemini, que propõe eventos com a cláusula literal. |

**Decisão humana auditável.** `exception_decision` e o histórico das sugestões guardam quem, o quê, o motivo e quando.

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

O banco é o maior custo; a IA fica abaixo de 20%. Alavancas:

- **Não extrair duas vezes:** hash do texto; reprocessar a origem não gera custo de IA.
- **Teto de vazão e de gasto:** limite da fila e alerta de orçamento a 50%, 90% e 100%.
- **Modelo menor por padrão:** Flash; maior só se a taxa de rejeição humana passar de um limite medido.
- **Escala a zero** fora do horário comercial; homologação sem alta disponibilidade e com `GEMINI_MODE=mock` (menos de US$ 40/mês).

## 5. Escala multi-categoria

O núcleo (ingestão, vigência, saldo e os 8 detectores comuns) não conhece categoria específica. O que muda por categoria fica em dois lugares:

1. **Parâmetros na tabela `category`:** meta de SLA, regra de desconto, arredondamento e prazo de residual. Categoria nova com regras padrão é uma linha, sem deploy. Regras nomeadas ficam num mapa fechado; nome desconhecido falha em vez de calcular errado.
2. **Detectores extras (Strategy):** mesma interface para todos; o `DetectorRegistry` devolve os 8 comuns mais os da categoria. Regra exclusiva é uma função nova registrada, sem mexer no núcleo.

Para volume, cada contrato é auditado de forma independente, com trava própria, e a auditoria se divide entre instâncias do Cloud Run. Próximo passo: índices por (`contract_code`, data) em preços, medições e movimentos.

## 6. Concorrência

Requisições paralelas e instâncias do Cloud Run concorrem apesar do event loop do Node; o banco coordena.

- **Trava por contrato.** Toda operação que grava começa travando o contrato (`pg_advisory_xact_lock`), cobrindo leitura, cálculo e gravação. Saldo trava a linha (`FOR UPDATE`). Colisão de `hashtext` só gera espera; muitos contratos pedem lotes.
- **Sem deadlock.** A ingestão trava todos os contratos no início, em ordem crescente. `40P01` e `40001` repetem até 3 vezes, com espera aleatória.
- **Prazo.** `lock_timeout` de 10 s, depois 409 "contrato ocupado, tente de novo".
- **Decisão dupla.** Status esperado desatualizado dá 409; histórico imutável por trigger.
- **Fila de extração.** Reserva atômica; presa há 5 min volta a pendente; reserva perdida descarta o resultado.
- **Limite do BFF.** Contador compartilhado no Postgres. Redis (Memorystore) é o padrão de mercado para esse contador e uma boa opção. Não foi usado por custo (a partir de ~US$ 35/mês mais conector de rede), já que o Postgres atende este volume.
