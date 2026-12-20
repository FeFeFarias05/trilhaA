import { Excecao, Prisma } from '@prisma/client';

export const dinheiro = (v: Prisma.Decimal | null): string | null =>
  v === null ? null : v.decimalPlaces() <= 2 ? v.toFixed(2) : v.toString();

export const excecaoPublica = (e: Excecao & { contrato: { cdRegional: string } }) => ({
  id: e.id,
  cdContrato: e.cdContrato,
  cdRegional: e.contrato.cdRegional,
  idMovimento: e.idMovimento,
  codigo: e.codigo,
  gravidade: e.gravidade,
  sentido: e.sentido,
  valorCobrado: dinheiro(e.valorCobrado),
  valorDevido: dinheiro(e.valorDevido),
  diferenca: dinheiro(e.diferenca),
  status: e.status,
  obsoleta: e.obsoleta,
  memoriaCalculo: e.memoriaCalculo,
});
