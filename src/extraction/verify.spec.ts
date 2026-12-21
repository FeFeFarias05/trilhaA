import { verify, ExistingEvent } from './verify';
import { Suggestion } from './suggestion';

const excerpt = 'Ficam suspensos os serviços de 10/03/2026 a 20/03/2026, sem faturamento.';
const text = `Termo.\n${excerpt.replace(' de 10', '\n de 10')} Fim.`;
const suspension: Suggestion = {
  type: 'SUSPENSION',
  startDate: '2026-03-10',
  endDate: '2026-03-20',
  amount: null,
  excerpt,
};

describe('conferir', () => {
  it('aceita a sugestão sustentada pelo trecho, mesmo com quebras de linha no documento', () => {
    expect(verify([suspension], text, [])).toEqual({
      accepted: [suspension],
      discards: {},
    });
  });

  it.each([
    ['formato: tipo desconhecido', { ...suspension, type: 'MULTA' as never }, 'FORMAT'],
    ['formato: suspensão sem início', { ...suspension, startDate: null }, 'FORMAT'],
    ['formato: data impossível', { ...suspension, endDate: '2026-02-30' }, 'FORMAT'],
    ['datas fora de ordem', { ...suspension, startDate: '2026-03-20', endDate: '2026-03-10' }, 'INVALID_DATES'],
    ['trecho inventado', { ...suspension, excerpt: 'Fica suspenso de 10/03/2026 a 20/04/2026.' }, 'EXCERPT_MISSING'],
    [
      'tipo sem palavra no trecho',
      { ...suspension, type: 'EARLY_TERMINATION' as const, startDate: null },
      'TYPE_NOT_IN_EXCERPT',
    ],
    ['data fora do trecho', { ...suspension, endDate: '2026-04-20' }, 'DATA_NOT_IN_EXCERPT'],
  ])('descarta %s', (_name, suggestion, reason) => {
    expect(verify([suggestion], text, [])).toEqual({
      accepted: [],
      discards: { [reason]: 1 },
    });
  });

  it('aceita data por extenso e valor com ou sem milhar', () => {
    const t = 'Acréscimo de R$ 20.000,00 a partir de 1º de março de 2026.';
    const addendum: Suggestion = {
      type: 'FINANCIAL_ADDENDUM',
      startDate: '2026-03-01',
      endDate: null,
      amount: '20000',
      excerpt: t,
    };
    expect(verify([addendum], t, []).accepted).toHaveLength(1);
    expect(verify([{ ...addendum, amount: '2000.00' }], t, []).discards).toEqual({ DATA_NOT_IN_EXCERPT: 1 });
  });

  it('descarta repetição de evento existente não rejeitado e repetição dentro da mesma resposta', () => {
    const existing: ExistingEvent = {
      type: 'SUSPENSION',
      status: 'APPROVED',
      startDate: new Date('2026-03-10T00:00:00.000Z'),
      endDate: new Date('2026-03-20T00:00:00.000Z'),
      amount: null,
    };
    expect(verify([suspension], text, [existing]).discards).toEqual({
      DUPLICATE: 1,
    });
    expect(verify([suspension], text, [{ ...existing, status: 'REJECTED' }]).accepted).toHaveLength(1);
    expect(verify([suspension, suspension], text, []).discards).toEqual({
      DUPLICATE: 1,
    });
  });

  it.each([
    ['número de data', '10', 'Acréscimo a partir de 10/03/2026.'],
    ['número do aditivo', '1', 'Aditivo nº 1 com acréscimo de valor.'],
    ['valor maior que começa igual', '20000', 'Acréscimo de R$ 20.000.000,00.'],
  ])('não confunde valor com %s', (_name, amount, t) => {
    const addendum: Suggestion = {
      type: 'FINANCIAL_ADDENDUM',
      startDate: null,
      endDate: null,
      amount,
      excerpt: t,
    };
    expect(verify([addendum], t, []).discards).toEqual({
      DATA_NOT_IN_EXCERPT: 1,
    });
  });
});
