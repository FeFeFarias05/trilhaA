import { InvalidSourceDateError, parseSourceDate } from './source-date';

describe('parseSourceDate', () => {
  it('converte DD/MM/YYYY para meia-noite UTC', () => {
    expect(parseSourceDate('10/03/2026').toISOString()).toBe('2026-03-10T00:00:00.000Z');
  });

  it.each(['31/02/2026', '2026-03-10', '', '29/02/2025', '10/13/2026', '00/01/2026', '1/3/2026'])(
    'rejeita "%s"',
    (text) => {
      expect(() => parseSourceDate(text)).toThrow(InvalidSourceDateError);
    },
  );

  it('aceita 29/02 de ano bissexto', () => {
    expect(parseSourceDate('29/02/2024').toISOString()).toBe('2024-02-29T00:00:00.000Z');
  });

  it('inclui o texto recebido na mensagem', () => {
    expect(() => parseSourceDate('31/02/2026')).toThrow('31/02/2026');
  });
});
