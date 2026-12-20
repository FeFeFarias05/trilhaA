import { Prisma } from '@prisma/client';
import { arredondarCentavos } from './dinheiro';

describe('arredondarCentavos', () => {
  it.each([
    ['9489.795918', '9489.8'],
    ['2.005', '2.01'],
    ['2.004', '2'],
  ])('%s vira %s', (entrada, esperado) => {
    expect(arredondarCentavos(new Prisma.Decimal(entrada)).toString()).toBe(esperado);
  });
});
