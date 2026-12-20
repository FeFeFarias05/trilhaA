export class DataOrigemInvalidaError extends Error {
  constructor(texto: string) {
    super(`Data de origem inválida: "${texto}"`);
    this.name = 'DataOrigemInvalidaError';
  }
}

const FORMATO = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export function parseDataOrigem(texto: string): Date {
  const partes = FORMATO.exec(texto);
  if (!partes) throw new DataOrigemInvalidaError(texto);
  const [dia, mes, ano] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    data.getUTCFullYear() !== ano ||
    data.getUTCMonth() !== mes - 1 ||
    data.getUTCDate() !== dia
  ) {
    throw new DataOrigemInvalidaError(texto);
  }
  return data;
}
