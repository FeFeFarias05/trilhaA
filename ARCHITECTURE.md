# ARCHITECTURE

Plataforma de auditoria contratual: cruza faturas SAP e medições de campo com o contrato vigente na data de execução do serviço. Este documento cobre a trilhaA (API NestJS + PostgreSQL); o cockpit e o BFF ficam na trilhaB. Tudo roda em `docker compose`; a topologia no GCP é desenho, e localmente a fila de extração é uma tabela processada dentro da API.

**Princípios.** (1) Vigência, preço, desconto de SLA e saldo são calculados só com SQL e `Decimal`, nunca por IA. (2) O Gemini sugere (`SUGGESTED`) e só vale depois que um auditor aprova. (3) As 5 tabelas de origem ficam no esquema `origem`, que a API lê com um papel de banco sem permissão de escrita. (4) O JWT carrega a regional; a API filtra por ela e o BFF confere de novo.

## 1. Topologia no GCP

```mermaid
flowchart LR
  LB[HTTPS Load Balancer + Cloud Armor] --> WEB[web] --> BFF[bff] --> API[api trilhaA]
  SCH[Cloud Scheduler] -->|a cada hora| API
  API -->|1 tarefa por documento| CT[Cloud Tasks]
  CT -->|retry com backoff| API
  API --> VX[Vertex AI Gemini]
  API --> SQL[(Cloud SQL PostgreSQL)]
  BFF --> SQL
  SM[Secret Manager] -.-> BFF & API
```

| Peça | Escolha | Por quê |
|------|---------|---------|
| Execução | **Cloud Run** (web, bff, api) | Mesmo `Dockerfile` do compose; escala a zero. Só o web é público. |
| Banco | **Cloud SQL PostgreSQL**, IP privado | Mesmo motor do local; backup e recuperação pontual. |
| Ingestão | **Cloud Scheduler** → `POST /ingestion` por hora | `upsert` idempotente pela chave natural da origem. |
| Extração por IA | **Cloud Tasks** + **Vertex AI Gemini** | Uma tarefa por documento novo, com limite de vazão, novas tentativas e fila de falhas. |
| Segredos e região | **Secret Manager**; `southamerica-east1` | `JWT_SECRET` e senhas nunca na imagem; dados no Brasil (LGPD). |

**Resiliência com a IA.** O Gemini fica fora do caminho crítico: se cair, exceções, saldo e vigência continuam, e só a extração espera na fila. A resposta tem esquema JSON fixo e passa por conferências determinísticas; o que falha é descartado e contado. `GEMINI_MODE=mock` usa um leitor de padrões, sem chave.

**Dados pessoais.** O modo real local usa o Google AI Studio (o plano gratuito pode treinar com o conteúdo, então só serve para o seed fictício); com dados reais, Vertex AI na região do Brasil. Antes do envio mascaram-se CPF, CNPJ, e-mail, CEP, telefone e nomes após marcadores; o próximo passo seria Cloud DLP. Trechos, sugestões e decisões são trilha de auditoria; retenção proposta de 5 anos após o contrato, a confirmar com o jurídico (a limpeza ainda não existe).

## 2. DER: modelagem própria vs. tabelas de origem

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

`origem` guarda as 5 tabelas como vieram; `audit` guarda a modelagem própria, montada pela ingestão:

| Origem | Problema | Modelagem própria |
|--------|----------|-------------------|
| `tb_contratos_mestre` | Datas em texto; aditivos em colunas fixas; prorrogação sobrescrita; suspensão e corte só em texto livre | `contract` com datas `date`; aditivos e prorrogação viram `contract_event`. `ds_obs_juridica` passa pela extração e entra como `SUGGESTED`, com a cláusula literal, até aprovação. |
| `tb_itens_lpu_origem` | Sem chave estrangeira; fim de vigência nulo após reajuste | `lpu_price`: vale a vigência de início mais recente que cobre a data de execução. |
| `tb_medicoes_campo` | Execução e aprovação separadas; SLA bruto | `measurement`: a data de execução é a competência; o desconto de SLA segue a regra da categoria. |
| `tb_faturas_sap` | Vários lançamentos por `nr_doc_miro`; boletim nulo; estorno positivo | `invoice_movement` (chave única documento e linha); estorno vira `balance_entry` negativo. Fatura sem boletim gera E5; sem preço vigente vira pendência. |
| `tb_anexos_ged` | Texto sem hash nem estrutura | `ged_document` + `document_extraction` (hash SHA-256, estado da fila): entrada do Gemini. |

## 3. Estimativa FinOps

Premissas (ordem de grandeza, preços de lista aproximados, a conferir na calculadora do GCP): 5.000 contratos, 3 documentos por contrato na carga inicial e 2 novos por ano; 8.000 tokens de entrada e 500 de saída por documento; 50 auditores com 20 perguntas por dia, 22 dias por mês, 4.000 tokens de entrada e 300 de saída; Gemini Flash a cerca de US$ 0,30 por milhão de tokens de entrada e US$ 2,50 por milhão de saída.

| Item | Custo por mês |
|------|---------------|
| Extração da carga inicial (15.000 docs, uma vez) | cerca de US$ 55, uma vez |
| Extração incremental (~850 docs) | cerca de US$ 3 |
| Assistente Q&A (22.000 perguntas) | cerca de US$ 43 |
| Cloud SQL (2 vCPU, 8 GB, alta disponibilidade, 100 GB) | cerca de US$ 200 |
| Cloud Run (escala a zero) e demais serviços | cerca de US$ 30 a 70 |
| **Total recorrente** | **cerca de US$ 280 a 320** |

O banco é o maior custo; a IA fica abaixo de 20%. Alavancas: não extrair duas vezes (hash do texto); teto de vazão e alerta de orçamento a 50%, 90% e 100%; Flash por padrão; homologação sem alta disponibilidade e com `GEMINI_MODE=mock` (menos de US$ 40).

## 4. Escala multi-categoria

O núcleo (ingestão, vigência, saldo e os 8 detectores comuns) não conhece categoria. O que muda por categoria fica em dois lugares: (1) **parâmetros na tabela `category`** (meta de SLA, desconto, arredondamento, prazo de residual): categoria com regras padrão é uma linha, sem deploy, e nome de regra desconhecido falha em vez de calcular errado; (2) **detectores extras (Strategy)**: mesma interface, e o `DetectorRegistry` devolve os 8 comuns mais os da categoria, sem mexer no núcleo. Para volume, cada contrato é auditado de forma independente, com trava própria, dividida entre instâncias do Cloud Run; próximo passo, índices por contrato e data.

## 5. Concorrência

O banco coordena as chamadas paralelas e as instâncias do Cloud Run. Toda gravação trava o contrato (`pg_advisory_xact_lock`) cobrindo leitura, cálculo e gravação; o saldo trava a linha (`FOR UPDATE`). A ingestão trava todos os contratos em ordem crescente (sem deadlock); `40P01` e `40001` repetem até 3 vezes com espera aleatória; `lock_timeout` de 10 s e depois 409. Decisão dupla com status desatualizado dá 409 e o histórico é imutável por trigger. A fila de extração reserva de forma atômica e devolve a pendente a tarefa presa há 5 min. O limite de requisições do BFF é um contador no Postgres; Redis seria o padrão de mercado, mas custa a partir de cerca de US$ 35 por mês e o Postgres atende este volume.
