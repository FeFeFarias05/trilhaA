import { Prisma } from '@prisma/client';
import { GRAVIDADE_POR_CODIGO } from '../gravidade';
import { CodigoExcecao, ContextoMovimento, ExcecaoDetectada, MemoriaCalculo, Sentido } from '../tipos';

function comparar(
  codigo: CodigoExcecao,
  ctx: ContextoMovimento,
  cobrado: Prisma.Decimal,
  devido: Prisma.Decimal,
  memoria: MemoriaCalculo,
): ExcecaoDetectada | null {
  if (cobrado.equals(devido)) return null;
  const sentido: Sentido = cobrado.gt(devido) ? 'A_MAIOR' : 'A_MENOR';
  return {
    codigo,
    gravidade: GRAVIDADE_POR_CODIGO[codigo],
    idMovimento: ctx.movimento.id,
    sentido,
    valorCobrado: cobrado,
    valorDevido: devido,
    diferenca: cobrado.minus(devido).abs(),
    memoria,
  };
}

export function detectarPrecoDivergente(ctx: ContextoMovimento): ExcecaoDetectada | null {
  const { movimento, boletim, precoVigente } = ctx;
  if (movimento.tpMovimento !== 'FATURA' || !boletim || !precoVigente) return null;
  const cobrado = movimento.vlUnitarioCobrado;
  if (cobrado.equals(precoVigente)) return null;
  const diferenca = cobrado.minus(precoVigente).abs();
  return comparar('E1', ctx, cobrado, precoVigente, {
    regra: 'Preço unitário cobrado diferente do preço da LPU vigente na data de execução',
    entradas: {
      vlUnitarioCobrado: cobrado.toFixed(2),
      precoVigente: precoVigente.toFixed(2),
    },
    passos: [
      `Preço unitário cobrado: ${cobrado.toFixed(2)}`,
      `Preço vigente da LPU: ${precoVigente.toFixed(2)}`,
      `Diferença absoluta: ${diferenca.toFixed(2)}`,
    ],
    resultado: `Preço unitário cobrado ${cobrado.gt(precoVigente) ? 'acima' : 'abaixo'} da LPU em ${diferenca.toFixed(2)}`,
  });
}

export function detectarSlaAbaixoMeta(ctx: ContextoMovimento): ExcecaoDetectada | null {
  const { movimento, boletim, precoVigente, regras } = ctx;
  if (movimento.tpMovimento !== 'FATURA' || !boletim || !precoVigente) return null;
  if (!boletim.pctSlaAtingido.lt(regras.slaMetaPct)) return null;
  const base = boletim.qtdMedida.mul(precoVigente);
  const { exato, arredondado } = regras.valorDevido(base, boletim.pctSlaAtingido);
  const cobrado = movimento.vlTotalMovimento;
  return comparar('E4', ctx, cobrado, arredondado, {
    regra: 'Valor cobrado diferente do valor devido após desconto proporcional por SLA abaixo da meta',
    entradas: {
      qtdMedida: boletim.qtdMedida.toString(),
      precoVigente: precoVigente.toFixed(2),
      pctSlaAtingido: boletim.pctSlaAtingido.toString(),
      slaMetaPct: regras.slaMetaPct.toString(),
      valorDevidoExato: exato.toString(),
      valorDevidoArredondado: arredondado.toFixed(2),
      vlTotalMovimento: cobrado.toFixed(2),
    },
    passos: [
      `Base: ${boletim.qtdMedida.toString()} x ${precoVigente.toFixed(2)} = ${base.toString()}`,
      `Valor devido exato com SLA ${boletim.pctSlaAtingido.toString()} e meta ${regras.slaMetaPct.toString()}: ${exato.toString()}`,
      `Valor devido arredondado em centavos: ${arredondado.toFixed(2)}`,
      `Valor cobrado no movimento: ${cobrado.toFixed(2)}`,
      `Diferença absoluta: ${cobrado.minus(arredondado).abs().toFixed(2)}`,
    ],
    resultado: `Valor cobrado ${cobrado.gt(arredondado) ? 'acima' : 'abaixo'} do devido com SLA abaixo da meta`,
  });
}

export function detectarQuantidadeAcimaMedido(ctx: ContextoMovimento): ExcecaoDetectada | null {
  const { movimento, boletim } = ctx;
  if (movimento.tpMovimento !== 'FATURA' || !boletim) return null;
  if (!movimento.qtdFaturada.gt(boletim.qtdMedida)) return null;
  const excedente = movimento.qtdFaturada.minus(boletim.qtdMedida);
  return {
    codigo: 'E7',
    gravidade: GRAVIDADE_POR_CODIGO.E7,
    idMovimento: movimento.id,
    sentido: null,
    valorCobrado: null,
    valorDevido: null,
    diferenca: null,
    memoria: {
      regra: 'Quantidade faturada maior que a quantidade medida no boletim',
      entradas: {
        qtdFaturada: movimento.qtdFaturada.toString(),
        qtdMedida: boletim.qtdMedida.toString(),
      },
      passos: [
        `Quantidade faturada: ${movimento.qtdFaturada.toString()}`,
        `Quantidade medida: ${boletim.qtdMedida.toString()}`,
        `Excedente: ${excedente.toString()}`,
      ],
      resultado: `Faturado ${excedente.toString()} acima do medido`,
    },
  };
}

export function detectarFaturaSemBoletim(ctx: ContextoMovimento): ExcecaoDetectada | null {
  const { movimento, boletim } = ctx;
  if (movimento.tpMovimento !== 'FATURA' || boletim) return null;
  return {
    codigo: 'E5',
    gravidade: GRAVIDADE_POR_CODIGO.E5,
    idMovimento: movimento.id,
    sentido: null,
    valorCobrado: null,
    valorDevido: null,
    diferenca: null,
    memoria: {
      regra: 'Fatura sem boletim de medição de referência',
      entradas: { idBoletimRef: 'nulo', nrDocMiro: movimento.nrDocMiro },
      passos: ['O movimento não referencia nenhum boletim de medição'],
      resultado: 'Fatura emitida sem boletim de medição',
    },
  };
}
