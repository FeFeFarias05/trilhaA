# Plano — Spec 010 (par com a spec 006 da trilhaB)

1. **Glossário único** (`specs/010-codigo-em-ingles/glossario.md`): cada identificador em português do código das duas trilhas com o nome em inglês. Termos do domínio com tradução fixa (ex.: exceção → exception, pendência → pending item, vigência → term, saldo → balance, medição → measurement, competência → service date, minuta → draft, sugestão → suggestion, regional → region).
2. **trilhaA primeiro**, porque a trilhaB depende das rotas e do JSON dela:
   - pastas, arquivos, classes, funções, variáveis e tipos;
   - rotas e campos do JSON;
   - Prisma: modelos e campos em inglês; esquema `origem` mapeado com `@map`/`@@map` para os nomes do PDF, sem migração;
   - migração de renomeação do esquema próprio: `ALTER SCHEMA auditoria RENAME TO audit`, `ALTER TABLE/COLUMN ... RENAME`, `ALTER TYPE ... RENAME VALUE`, recriação das funções e triggers e do provisionamento de papéis;
   - testes atualizados; nenhum texto para o usuário muda.
3. **trilhaB depois**: cliente da trilhaA com as rotas e campos novos, BFF, migração de renomeação do esquema `bff`, web (inclusive rotas `/api/...`) e testes.
4. **Docs** em português, só com os nomes de rotas, tabelas e campos atualizados (README, ARCHITECTURE, DECISIONS, PROMPTS).
5. **Verificação**: tsc, lint, testes de unidade e integração, `next build`, migração rodando sobre o banco atual do Docker sem perder dados, e o fluxo completo no navegador.
