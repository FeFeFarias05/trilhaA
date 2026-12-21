export class InvalidSourceDateError extends Error {
  constructor(text: string) {
    super(`Data de origem inválida: "${text}"`);
    this.name = 'InvalidSourceDateError';
  }
}

const FORMAT = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export function parseSourceDate(text: string): Date {
  const parts = FORMAT.exec(text);
  if (!parts) throw new InvalidSourceDateError(text);
  const [day, month, year] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new InvalidSourceDateError(text);
  }
  return date;
}
