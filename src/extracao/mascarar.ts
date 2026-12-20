const REGRAS: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[E-MAIL]'],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[CNPJ]'],
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF]'],
  [/(\(?\b\d{2}\)?\s?)?\b9?\d{4}-\d{4}\b/g, '[TELEFONE]'],
];

export const mascarar = (texto: string): string =>
  REGRAS.reduce(
    (atual, [padrao, troca]) => atual.replace(padrao, troca),
    texto,
  );
