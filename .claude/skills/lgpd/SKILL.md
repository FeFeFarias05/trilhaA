---
name: lgpd
description: Use ao tratar dados pessoais, logs, documentos do GED, prompts enviados ao Gemini, trilha de auditoria ou retenção de dados. Aplica princípios da LGPD ao projeto de auditoria contratual.
---

# LGPD

Contratos e anexos podem conter dados pessoais (nomes, CPF, e-mail, telefone, endereço de representantes e signatários).

## Checklist

1. **Minimização:** só ingerir e persistir os campos necessários à auditoria.
2. **Mascaramento antes da IA:** remover ou mascarar CPF, CNPJ de pessoa física, e-mail, telefone e endereço antes de enviar texto ao Gemini.
3. **Finalidade:** cada dado pessoal tem finalidade declarada no `spec.md` da feature.
4. **Logs:** nunca registrar conteúdo de documentos, prompts completos nem identificadores pessoais; logar ids e metadados.
5. **Trilha de auditoria:** decisão humana grava quem decidiu, quando, o que decidiu e a justificativa, de forma imutável.
6. **Isolamento:** dados de uma regional não aparecem para outra, incluindo respostas do assistente Q&A.
7. **Retenção:** definir prazo e forma de eliminação para texto extraído e saídas da IA.
8. **Transparência:** saídas de IA rotuladas como sugestão, com origem e versão do prompt.
9. **Seed e testes:** dados fictícios; nunca dados reais.

## Como usar

Para cada item aplicável ao diff, diga se passa ou falha, com arquivo e linha. Em caso de dúvida jurídica, registre como pergunta para a autora decidir.
