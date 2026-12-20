import { Prisma } from '@prisma/client';

export interface MovimentoSaldo {
  id: number;
  tpMovimento: 'FATURA' | 'ESTORNO';
  dtEmissaoNf: Date;
  vlTotalMovimento: Prisma.Decimal;
}

export interface LancamentoCalculado {
  idMovimento: number;
  valorAssinado: Prisma.Decimal;
  saldoApos: Prisma.Decimal;
  ordem: number;
}

export function calcularLancamentos(movimentos: MovimentoSaldo[]): LancamentoCalculado[] {
  const ordenados = [...movimentos].sort(
    (a, b) => a.dtEmissaoNf.getTime() - b.dtEmissaoNf.getTime() || a.id - b.id,
  );
  let acumulado = new Prisma.Decimal(0);
  return ordenados.map((m, i) => {
    const valorAssinado =
      m.tpMovimento === 'ESTORNO' ? m.vlTotalMovimento.neg() : m.vlTotalMovimento;
    acumulado = acumulado.plus(valorAssinado);
    return { idMovimento: m.id, valorAssinado, saldoApos: acumulado, ordem: i + 1 };
  });
}
