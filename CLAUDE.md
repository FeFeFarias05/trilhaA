# Constituição — Trilha A (Backend Sênior)

Auditoria contratual corporativa. NestJS + TypeScript + PostgreSQL + Jest + Vertex AI/Gemini.
Este repositório expõe a API consumida pelo repositório `trilhaB`.

## Quem decide

- Toda decisão de arquitetura, regra de negócio e escopo é da Fernanda.
- A IA propõe alternativas com prós e contras, nunca decide sozinha e nunca amplia escopo sem pedir.

## Fluxo SDD

- Nenhum código de produto sem spec aprovada pela Fernanda.
- Cada feature vive em `specs/NNN-tema/` com `spec.md` (o quê e por quê), `plan.md` (como) e `tasks.md` (passos).
- Ordem obrigatória: spec aprovada, plan aprovado, tasks, implementação, revisão.
- Mudou a decisão: atualizar a spec antes do código.

## Git

- Gitflow: `main` (releases), `develop` (integração), `feature/*`, `release/*`, `hotfix/*`.
- Nunca commitar direto em `main` ou `develop`; feature sai de `develop` e volta por merge com `--no-ff`.
- Commits no padrão `tipo: descrição` em minúsculas e no imperativo. Tipos: `feat`, `fix`, `chore`, `docs`, `test`, `refactor`, `ci`.
- NUNCA incluir `Co-Authored-By`, `Generated with`, nem qualquer menção a Claude ou IA em commits, PRs ou trailers. O hook `.githooks/commit-msg` rejeita isso.
- Ativar os hooks uma vez por clone: `git config core.hooksPath .githooks`.

## Código

- Sem comentários no código. Nomes e estrutura devem bastar. Documentação vai em `.md`.
- TypeScript estrito, sem `any`.
- Menos código é melhor: sem abstração sem necessidade comprovada.

## Diretrizes de arquitetura (do desafio)

1. Cálculos financeiros, saldo e vigência são 100% determinísticos, nunca dependem de IA.
2. IA só extrai e sugere; todo resultado de IA é auditável e exige aprovação humana antes de impactar o sistema.
3. Regras gerais ficam no núcleo; regras por categoria ficam isoladas e plugáveis, sem reescrever o núcleo.
4. Tabelas de origem são somente leitura; a modelagem própria ingere e consolida.
5. Principais prompts e ajustes manuais são registrados em `PROMPTS.md`.

## Entregáveis da trilha

- `ARCHITECTURE.md` (máx. 3 páginas): topologia GCP, DER, FinOps, escala multi-categoria.
- `PROMPTS.md`.
- Consolidação temporal e controle de saldo; motor extensível por categoria; pipeline Gemini (`.env` com chave real ou mock), aprovação humana e resiliência.
- Testes Jest: reajustes retroativos, suspensões, encerramento com residual, prorrogação sem verba, estornos, concorrência.

## Qualidade e segurança

- Antes de abrir merge para `develop`: rodar os agentes `code-reviewer` e `security-privacy-reviewer`.
- Consultar as skills `owasp`, `lgpd` e `revisor` ao tocar em autenticação, dados pessoais, IA ou cálculo.
- Segredos só em `.env`, nunca versionados.
- A memória de cálculo contém apenas números, datas, códigos e identificadores internos; nunca CPF, CNPJ, nome de pessoa ou de fornecedor, e-mail ou telefone. Vale para todo detector novo.
