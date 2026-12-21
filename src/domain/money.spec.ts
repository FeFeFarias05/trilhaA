import { Prisma } from '@prisma/client';
import { roundCents } from './money';

describe('roundCents', () => {
  it.each([
    ['9489.795918', '9489.8'],
    ['2.005', '2.01'],
    ['2.004', '2'],
  ])('%s vira %s', (input, expected) => {
    expect(roundCents(new Prisma.Decimal(input)).toString()).toBe(expected);
  });
});
