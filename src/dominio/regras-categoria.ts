import { Prisma } from '@prisma/client';
import { arredondarCentavos } from './dinheiro';

export interface RegrasCategoria {
  slaMetaPct: Prisma.Decimal;
  prazoResidualDias: number;
  valorDevido(
    base: Prisma.Decimal,
    slaPct: Prisma.Decimal,
  ): { exato: Prisma.Decimal; arredondado: Prisma.Decimal };
}

type Desconto = (base: Prisma.Decimal, slaPct: Prisma.Decimal, meta: Prisma.Decimal) => Prisma.Decimal;
type Arredondamento = (valor: Prisma.Decimal) => Prisma.Decimal;

const descontos: Record<string, Desconto> = {
  PROPORCIONAL: (base, slaPct, meta) =>
    base.mul(Prisma.Decimal.max(0, Prisma.Decimal.min(1, slaPct.div(meta)))),
};

const arredondamentos: Record<string, Arredondamento> = {
  MEIO_PARA_CIMA: arredondarCentavos,
};

function buscar<T>(mapa: Record<string, T>, nome: string, tipo: string): T {
  if (!Object.prototype.hasOwnProperty.call(mapa, nome)) {
    throw new Error(`${tipo} desconhecida: ${nome}`);
  }
  return mapa[nome];
}

export function resolverRegras(config: {
  slaMetaPct: Prisma.Decimal;
  regraDescontoSla: string;
  regraArredondamento: string;
  prazoResidualDias: number;
}): RegrasCategoria {
  if (!config.slaMetaPct.greaterThan(0)) {
    throw new Error(`Meta de SLA deve ser maior que zero: ${config.slaMetaPct.toString()}`);
  }
  const desconto = buscar(descontos, config.regraDescontoSla, 'Regra de desconto de SLA');
  const arredondar = buscar(arredondamentos, config.regraArredondamento, 'Regra de arredondamento');
  return {
    slaMetaPct: config.slaMetaPct,
    prazoResidualDias: config.prazoResidualDias,
    valorDevido(base, slaPct) {
      const exato = desconto(base, slaPct, config.slaMetaPct);
      return { exato, arredondado: arredondar(exato) };
    },
  };
}
