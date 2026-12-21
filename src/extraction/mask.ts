const RULES: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[E-MAIL]'],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[CNPJ]'],
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF]'],
  [/\b\d{5}-\d{3}\b/g, '[CEP]'],
  [/(\+55\s?)?(\(?\b\d{2}\)?\s?)?\b9?\d{4}[-\s]\d{4}\b/g, '[TELEFONE]'],
  [
    /\b(?:[Rr]ua|R\.|[Aa]venida|[Aa]v\.|[Tt]ravessa|[Aa]lameda|[Rr]odovia|[Ee]strada|[Pp]raça|[Ll]argo)\s+[^,;\n]{1,80}(?:,\s*(?:n[º°o.]?\s*)?\d{1,6}[A-Za-z]?)?/g,
    '[ENDEREÇO]',
  ],
  [
    /\b(Sra?\.|Dra?\.|[Aa]ssinad[oa] por|[Rr]epresentad[oa] por|[Ff]iscal(?: do contrato)?:?|[Gg]estor do contrato:?|[Rr]esponsável:?|[Tt]estemunha:?|[Pp]rocurador(?:a)?:?)\s+(?:(?:Sra?|Dra?)\.\s+)?[A-ZÀ-Ý][a-zà-ÿ]{1,30}(?:\s+(?:(?:d[aeo]s?|e)\s+)?[A-ZÀ-Ý][a-zà-ÿ]{1,30}){0,5}/g,
    '$1 [NOME]',
  ],
];

export const mask = (text: string): string =>
  RULES.reduce((current, [pattern, replacement]) => current.replace(pattern, replacement), text);
