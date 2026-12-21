import { Prisma, ClauseType } from '@prisma/client';
import { CATEGORIES, ContractSeed } from './data';

export interface ClauseSeed {
  type: ClauseType;
  addendumNumber: string | null;
  text: string;
}

export const itemOf = (categoryCode: string): string => `${categoryCode}-01`;

export const priceAddendum = (index: number): string | null => (index === 0 ? null : `ADITIVO-${index}`);

export const contractDocumentId = (contractCode: string): string => `GED-${contractCode}-CONTRATO`;

const brl = (amount: string): string => {
  const [integer, fraction] = new Prisma.Decimal(amount).toFixed(2).split('.');
  return `R$ ${integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${fraction}`;
};

export function clausesOf(c: ContractSeed): ClauseSeed[] {
  const item = itemOf(c.categoryCode);
  const target = CATEGORIES.find((k) => k.categoryCode === c.categoryCode)?.slaTargetPct ?? '98';
  const ceiling = c.addendum1
    ? `Cláusula 5ª — Valor global. O valor máximo do contrato é de ${brl(c.ceiling)}, acrescido de ${brl(c.addendum1)} pelo aditivo financeiro nº 1.`
    : `Cláusula 5ª — Valor global. O valor máximo do contrato é de ${brl(c.ceiling)}.`;
  return [
    {
      type: 'TERM',
      addendumNumber: null,
      text: `Cláusula 2ª — Prazo. O contrato vigora de ${c.start} a ${c.end}.`,
    },
    ...c.prices.map((p, i): ClauseSeed => ({
      type: 'PRICE',
      addendumNumber: priceAddendum(i),
      text:
        i === 0
          ? `Cláusula 3ª — Preço. O preço unitário do item ${item} é de ${brl(p.amount)} a partir de ${p.start}.`
          : `Aditivo nº ${i} — Reajuste. O preço unitário do item ${item} passa a ${brl(p.amount)} a partir de ${p.start}.`,
    })),
    {
      type: 'SLA',
      addendumNumber: null,
      text: `Cláusula 4ª — Nível de serviço. A meta de SLA é de ${target}%; abaixo da meta, o pagamento é proporcional ao SLA atingido.`,
    },
    { type: 'CEILING', addendumNumber: null, text: ceiling },
  ];
}

export const contractText = (c: ContractSeed): string =>
  [`Contrato ${c.contractCode}.`, ...clausesOf(c).map((k) => k.text)].join(' ');
