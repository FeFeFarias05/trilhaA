import { DataOrigemInvalidaError, parseDataOrigem } from './data-origem';

describe('parseDataOrigem', () => {
  it('converte DD/MM/YYYY para meia-noite UTC', () => {
    expect(parseDataOrigem('10/03/2026').toISOString()).toBe('2026-03-10T00:00:00.000Z');
  });

  it.each(['31/02/2026', '2026-03-10', ''])('rejeita "%s"', (texto) => {
    expect(() => parseDataOrigem(texto)).toThrow(DataOrigemInvalidaError);
  });

  it('inclui o texto recebido na mensagem', () => {
    expect(() => parseDataOrigem('31/02/2026')).toThrow('31/02/2026');
  });
});
