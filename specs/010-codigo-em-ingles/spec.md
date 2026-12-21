# Spec 010 — Código em inglês

Status: aprovada em 2026-12-20. Executar depois de terminar toda a implementação ("termina de implementar tudo, daí depois tu passa para inglês"). Só o código vai para inglês; documentação fica em português.

## Por quê

O código mistura português e inglês. O PDF define a rota `/contracts/:id/ask` em inglês. Decisão de 2026-12-20: "Se no PDF dá essa rota em inglês, bota tudo em inglês", com escopo "Código inteiro".

## O que muda para inglês

- Nomes de variáveis, funções, classes, tipos, arquivos e pastas de `src/`, `prisma/` e testes.
- Rotas HTTP e campos do JSON da API (ex.: `/sugestoes/:id/decisao` vira `/suggestions/:id/decision`; `cdRegional` vira `regionalCode`). O par na trilhaB (spec 006) muda junto.
- Tabelas, colunas, enums e valores de enum da camada própria (esquema `auditoria`, que passa a se chamar `audit`), por migração com `ALTER ... RENAME`, sem perder dados. Funções e triggers que citam colunas são recriadas.
- Mensagens de log e de commit.

## O que continua em português

- Esquema `origem`: tabelas e colunas são as do PDF e não podem ser alteradas. No Prisma, os modelos e campos ganham nome em inglês com `@map` para o nome original.
- Mensagens de erro e textos mostrados ao usuário.
- Documentação: README, ARCHITECTURE, PROMPTS, specs.
- Commits antigos.

## Como

1. Glossário único português → inglês (`glossario.md` nesta pasta), usado pelas duas trilhas.
2. Renomear com busca e troca guiada pelo glossário, pasta por pasta, rodando `tsc`, lint e testes a cada passo.
3. Migração de renomeação do banco e regeneração do Prisma Client.
4. Revisão (`code-reviewer`) e teste de ponta a ponta no navegador.

## Aceite

- Nenhum identificador em português no código, exceto o mapeamento do esquema `origem` e textos para o usuário.
- Mesmo número de testes, todos passando, nas duas trilhas.
- Banco antigo migra sem perda de dados (seed e decisões existentes continuam lá).
- Fluxo completo funciona no navegador: login, exceções, workspace, minuta, sugestões.
