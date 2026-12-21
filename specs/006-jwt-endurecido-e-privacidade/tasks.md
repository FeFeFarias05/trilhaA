# Tarefas 006

## Task 1: Token com iss, aud e idade máxima; privacidade da memória

**Files:**
- Modify: `src/auth/jwt-auth.guard.ts`, `src/auth/auth.module.ts`, `src/auth/token-teste.ts`, `scripts/token-teste.js`, `src/auth/auth.spec.ts` e demais testes que assinam token, `README.md`, `CLAUDE.md`
- Create: `src/auth/constantes-token.ts`, `src/excecoes/privacidade.ts`, `src/excecoes/privacidade.spec.ts`, teste de integração sobre o seed

**Interfaces:**
- Produces: claims `iss=trilha-bff`, `aud=trilha-a-api`, `iat` obrigatório; `contemDadoPessoal(texto: string): boolean`.

- [x] **Step 1: Testes.** Token com `iss` ausente, errado; `aud` ausente, errado; `iat` ausente; `iat` há 2h01 com `exp` futuro → 401; token válido passa; `contemDadoPessoal` reconhece CPF com e sem pontos, CNPJ com e sem pontos, e-mail, telefone, e não marca números de contrato, valores em reais, datas nem `nrDocMiro`; teste de integração percorre `memoriaCalculo` de todas as exceções e pendências do seed (serializada em texto) e exige zero ocorrências.
- [x] **Step 2: Ver falhar.**
- [x] **Step 3: Implementar.**
- [x] **Step 4: Verificar.** `npx tsc --noEmit`, `npm test`, `npm run test:int`; Docker do zero: token novo funciona, token sem `iss` ou antigo responde 401, `/excecoes` do gestor continua com 12.
- [x] **Step 5: Commit** `feat: require issuer, audience and max age on the token and guard memoria privacy`.
