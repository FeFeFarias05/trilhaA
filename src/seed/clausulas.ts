import { Prisma, TipoClausula } from '@prisma/client';
import { CATEGORIAS, ContratoSeed } from './dados';

export interface ClausulaSeed {
  tipo: TipoClausula;
  nrAditivo: string | null;
  texto: string;
}

export const itemDe = (cdCategoria: string): string => `${cdCategoria}-01`;

export const aditivoDoPreco = (indice: number): string | null => (indice === 0 ? null : `ADITIVO-${indice}`);

export const idDocumentoContrato = (cdContrato: string): string => `GED-${cdContrato}-CONTRATO`;

const reais = (valor: string): string => {
  const [inteiro, fracao] = new Prisma.Decimal(valor).toFixed(2).split('.');
  return `R$ ${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${fracao}`;
};

export function clausulasDe(c: ContratoSeed): ClausulaSeed[] {
  const item = itemDe(c.cdCategoria);
  const meta = CATEGORIAS.find((k) => k.cdCategoria === c.cdCategoria)?.slaMetaPct ?? '98';
  const teto = c.aditivo1
    ? `Cláusula 5ª — Valor global. O valor máximo do contrato é de ${reais(c.teto)}, acrescido de ${reais(c.aditivo1)} pelo aditivo financeiro nº 1.`
    : `Cláusula 5ª — Valor global. O valor máximo do contrato é de ${reais(c.teto)}.`;
  return [
    {
      tipo: 'PRAZO',
      nrAditivo: null,
      texto: `Cláusula 2ª — Prazo. O contrato vigora de ${c.inicio} a ${c.fim}.`,
    },
    ...c.precos.map((p, i): ClausulaSeed => ({
      tipo: 'PRECO',
      nrAditivo: aditivoDoPreco(i),
      texto:
        i === 0
          ? `Cláusula 3ª — Preço. O preço unitário do item ${item} é de ${reais(p.valor)} a partir de ${p.inicio}.`
          : `Aditivo nº ${i} — Reajuste. O preço unitário do item ${item} passa a ${reais(p.valor)} a partir de ${p.inicio}.`,
    })),
    {
      tipo: 'SLA',
      nrAditivo: null,
      texto: `Cláusula 4ª — Nível de serviço. A meta de SLA é de ${meta}%; abaixo da meta, o pagamento é proporcional ao SLA atingido.`,
    },
    { tipo: 'TETO', nrAditivo: null, texto: teto },
  ];
}

export const textoDoContrato = (c: ContratoSeed): string =>
  [`Contrato ${c.cdContrato}.`, ...clausulasDe(c).map((k) => k.texto)].join(' ');
