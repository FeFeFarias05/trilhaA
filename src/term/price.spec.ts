import { currentPrice } from './price';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const prices = [
  { serviceItemCode: 'A', termStartDate: d('2026-01-01'), termEndDate: d('2026-04-30'), amount: 10 },
  { serviceItemCode: 'A', termStartDate: d('2026-05-01'), termEndDate: null, amount: 11 },
  { serviceItemCode: 'B', termStartDate: d('2026-01-01'), termEndDate: null, amount: 99 },
];

describe('currentPrice', () => {
  it('resolve o preço pela data de execução', () => {
    expect(currentPrice(prices, 'A', d('2026-04-15'))?.amount).toBe(10);
    expect(currentPrice(prices, 'A', d('2026-04-30'))?.amount).toBe(10);
    expect(currentPrice(prices, 'A', d('2026-05-01'))?.amount).toBe(11);
  });

  it('aceita fim nulo como aberto', () => {
    expect(currentPrice(prices, 'A', d('2026-12-31'))?.amount).toBe(11);
  });

  it('devolve null antes do primeiro preço', () => {
    expect(currentPrice(prices, 'A', d('2025-12-31'))).toBeNull();
  });

  it('devolve null para item sem preço', () => {
    expect(currentPrice(prices, 'Z', d('2026-02-01'))).toBeNull();
  });

  it('com o mesmo início vale o primeiro do array', () => {
    const equalStarts = [
      { serviceItemCode: 'A', termStartDate: d('2026-03-01'), termEndDate: null, amount: 7 },
      { serviceItemCode: 'A', termStartDate: d('2026-03-01'), termEndDate: null, amount: 8 },
    ];
    expect(currentPrice(equalStarts, 'A', d('2026-04-01'))?.amount).toBe(7);
  });

  it('em sobreposição vale o de maior início', () => {
    const overlapping = [
      { serviceItemCode: 'A', termStartDate: d('2026-01-01'), termEndDate: null, amount: 1 },
      { serviceItemCode: 'A', termStartDate: d('2026-03-01'), termEndDate: null, amount: 2 },
    ];
    expect(currentPrice(overlapping, 'A', d('2026-04-01'))?.amount).toBe(2);
  });
});
