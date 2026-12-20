# Plano 006

Status: aprovado.

- `JwtModule` e o guard passam `issuer`, `audience` e `maxAge: '2h'` na verificação, com `iat` obrigatório (o guard rejeita payload sem `iat` numérico).
- Constantes `EMISSOR_TOKEN` e `AUDIENCIA_TOKEN` num único arquivo em `src/auth`.
- `assinarToken`/`token-teste` e os testes existentes passam a incluir `iss`, `aud` e `iat`.
- Verificador de privacidade em `src/excecoes` (função pura, testada) e teste de integração sobre o seed.
- README (pt-BR) atualizado: claims esperadas e idade máxima; `CLAUDE.md` com a regra de privacidade.
- Revisões `code-reviewer` e `security-privacy-reviewer` antes do merge.
