import { Prisma } from '@prisma/client';
import { calcularLancamentos, MovimentoSaldo } from './lancamentos';

const mov = (
  id: number,
  tpMovimento: 'FATURA' | 'ESTORNO',
  dtEmissaoNf: string,
  valor: number,
): MovimentoSaldo => ({
  id,
  tpMovimento,
  dtEmissaoNf: new Date(`${dtEmissaoNf}T00:00:00.000Z`),
  vlTotalMovimento: new Prisma.Decimal(valor),
});

describe('calcularLancamentos', () => {
  it('ordena por data de emissão e acumula o saldo', () => {
    const r = calcularLancamentos([
      mov(1, 'FATURA', '2024-04-10', 70000),
      mov(2, 'FATURA', '2024-03-10', 60000),
    ]);

    expect(r.map((l) => l.idMovimento)).toEqual([2, 1]);
    expect(r.map((l) => l.ordem)).toEqual([1, 2]);
    expect(r[0].saldoApos.toString()).toBe('60000');
    expect(r[1].saldoApos.toString()).toBe('130000');
  });

  it('estorno entra negativo e reduz o saldo', () => {
    const r = calcularLancamentos([
      mov(1, 'FATURA', '2024-03-10', 60000),
      mov(2, 'ESTORNO', '2024-03-20', 3000),
    ]);

    expect(r[1].valorAssinado.toString()).toBe('-3000');
    expect(r[1].saldoApos.toString()).toBe('57000');
  });

  it('desempata pela data usando o id', () => {
    const r = calcularLancamentos([
      mov(5, 'FATURA', '2024-03-10', 10),
      mov(3, 'FATURA', '2024-03-10', 20),
    ]);

    expect(r.map((l) => l.idMovimento)).toEqual([3, 5]);
  });

  it('retorna vazio sem movimentos', () => {
    expect(calcularLancamentos([])).toEqual([]);
  });
});
