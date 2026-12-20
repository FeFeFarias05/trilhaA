import { Prisma } from '@prisma/client';
import { resolverRegras } from '../../dominio/regras-categoria';
import { ContextoMovimento } from '../tipos';
import {
  detectarFaturaSemBoletim,
  detectarPrecoDivergente,
  detectarQuantidadeAcimaMedido,
  detectarSlaAbaixoMeta,
} from './item';

const D = (v: string | number) => new Prisma.Decimal(v);

const regras = resolverRegras({
  slaMetaPct: D(98),
  regraDescontoSla: 'PROPORCIONAL',
  regraArredondamento: 'MEIO_PARA_CIMA',
  prazoResidualDias: 90,
});

function ctx(o: {
  cobrado?: number | string;
  total?: number | string;
  qtdFaturada?: number | string;
  qtdMedida?: number | string;
  sla?: number | string;
  preco?: number | string | null;
  boletim?: boolean;
  tipo?: 'FATURA' | 'ESTORNO';
}): ContextoMovimento {
  return {
    movimento: {
      id: 1,
      nrDocMiro: 'MIRO-1',
      cdContrato: 'C1',
      idBoletimRef: o.boletim === false ? null : 'B1',
      tpMovimento: o.tipo ?? 'FATURA',
      dtEmissaoNf: new Date('2025-01-10'),
      qtdFaturada: D(o.qtdFaturada ?? 100),
      vlUnitarioCobrado: D(o.cobrado ?? 100),
      vlTotalMovimento: D(o.total ?? 10000),
    },
    boletim:
      o.boletim === false
        ? null
        : {
            idBoletim: 'B1',
            cdItemServico: 'I1',
            dtExecucaoServico: new Date('2025-01-05'),
            qtdMedida: D(o.qtdMedida ?? 100),
            pctSlaAtingido: D(o.sla ?? 100),
          },
    precoVigente: o.preco === null ? null : D(o.preco ?? 100),
    regras,
    janela: { dtInicio: new Date('2024-01-01'), dtFimOriginal: new Date('2030-01-01'), eventos: [] },
    corte: null,
  };
}

describe('E1 detectarPrecoDivergente', () => {
  it('cobrado acima da LPU', () => {
    const e = detectarPrecoDivergente(ctx({ cobrado: 101 }));
    expect(e?.codigo).toBe('E1');
    expect(e?.gravidade).toBe('MEDIA');
    expect(e?.sentido).toBe('A_MAIOR');
    expect(e?.diferenca?.equals(1)).toBe(true);
    expect(e?.memoria.entradas.vlUnitarioCobrado).toBe('101');
    expect(e?.memoria.entradas.precoVigente).toBe('100');
  });

  it('cobrado igual', () => {
    expect(detectarPrecoDivergente(ctx({ cobrado: 100 }))).toBeNull();
  });

  it('decimais de escala diferente e valor igual não geram E1', () => {
    expect(detectarPrecoDivergente(ctx({ cobrado: '100.0', preco: '100.00' }))).toBeNull();
  });

  it('preserva quatro casas decimais', () => {
    const e = detectarPrecoDivergente(ctx({ cobrado: '10.1239', preco: '10.1234' }));
    expect(e?.sentido).toBe('A_MAIOR');
    expect(e?.valorCobrado?.toString()).toBe('10.1239');
    expect(e?.valorDevido?.toString()).toBe('10.1234');
    expect(e?.diferenca?.toString()).toBe('0.0005');
    expect(e?.memoria.entradas.vlUnitarioCobrado).toBe('10.1239');
    expect(e?.memoria.entradas.precoVigente).toBe('10.1234');
  });

  it('cobrado abaixo da LPU', () => {
    const e = detectarPrecoDivergente(ctx({ cobrado: 99 }));
    expect(e?.sentido).toBe('A_MENOR');
    expect(e?.diferenca?.equals(1)).toBe(true);
  });

  it('sem preço vigente, sem boletim ou estorno', () => {
    expect(detectarPrecoDivergente(ctx({ cobrado: 101, preco: null }))).toBeNull();
    expect(detectarPrecoDivergente(ctx({ cobrado: 101, boletim: false }))).toBeNull();
    expect(detectarPrecoDivergente(ctx({ cobrado: 101, tipo: 'ESTORNO' }))).toBeNull();
  });
});

describe('E4 detectarSlaAbaixoMeta', () => {
  it('total acima do devido', () => {
    const e = detectarSlaAbaixoMeta(ctx({ sla: 93, total: 10000 }));
    expect(e?.codigo).toBe('E4');
    expect(e?.gravidade).toBe('MEDIA');
    expect(e?.sentido).toBe('A_MAIOR');
    expect(e?.valorCobrado?.equals('10000')).toBe(true);
    expect(e?.valorDevido?.equals('9489.80')).toBe(true);
    expect(e?.diferenca?.equals('510.20')).toBe(true);
    expect(e?.memoria.entradas.valorDevidoArredondado).toBe('9489.80');
    expect(e?.memoria.entradas.valorDevidoExato).toBe(
      D(10000).mul(D(93).div(98)).toString(),
    );
    expect(e?.memoria.passos.length).toBeGreaterThan(0);
  });

  it('total abaixo do devido', () => {
    const e = detectarSlaAbaixoMeta(ctx({ sla: 93, total: 9000 }));
    expect(e?.sentido).toBe('A_MENOR');
    expect(e?.diferenca?.equals('489.80')).toBe(true);
  });

  it('um centavo acima', () => {
    const e = detectarSlaAbaixoMeta(ctx({ sla: 93, total: '9489.81' }));
    expect(e?.sentido).toBe('A_MAIOR');
    expect(e?.diferenca?.equals('0.01')).toBe(true);
  });

  it('total igual ao devido', () => {
    expect(detectarSlaAbaixoMeta(ctx({ sla: 93, total: '9489.80' }))).toBeNull();
  });

  it('SLA na meta ou acima', () => {
    expect(detectarSlaAbaixoMeta(ctx({ sla: 98 }))).toBeNull();
    expect(detectarSlaAbaixoMeta(ctx({ sla: 100 }))).toBeNull();
  });

  it('quantidade medida zero com total diferente de zero', () => {
    const e = detectarSlaAbaixoMeta(ctx({ sla: 93, qtdMedida: 0, total: 10000 }));
    expect(e?.sentido).toBe('A_MAIOR');
    expect(e?.valorDevido?.equals(0)).toBe(true);
    expect(e?.diferenca?.equals(10000)).toBe(true);
  });

  it('sem preço vigente, sem boletim ou estorno', () => {
    expect(detectarSlaAbaixoMeta(ctx({ sla: 93, preco: null }))).toBeNull();
    expect(detectarSlaAbaixoMeta(ctx({ sla: 93, boletim: false }))).toBeNull();
    expect(detectarSlaAbaixoMeta(ctx({ sla: 93, tipo: 'ESTORNO' }))).toBeNull();
  });
});

describe('E7 detectarQuantidadeAcimaMedido', () => {
  it('faturado acima do medido', () => {
    const e = detectarQuantidadeAcimaMedido(ctx({ qtdFaturada: 120, qtdMedida: 100 }));
    expect(e?.codigo).toBe('E7');
    expect(e?.gravidade).toBe('ALTA');
    expect(e?.memoria.entradas.qtdFaturada).toBe('120');
    expect(e?.memoria.entradas.qtdMedida).toBe('100');
  });

  it('quantidade medida zero com faturamento positivo', () => {
    const e = detectarQuantidadeAcimaMedido(ctx({ qtdFaturada: 5, qtdMedida: 0 }));
    expect(e?.codigo).toBe('E7');
    expect(e?.memoria.entradas.qtdMedida).toBe('0');
  });

  it('faturado igual ao medido com escalas diferentes', () => {
    expect(detectarQuantidadeAcimaMedido(ctx({ qtdFaturada: '100.0', qtdMedida: '100.00' }))).toBeNull();
  });

  it('faturado igual ao medido', () => {
    expect(detectarQuantidadeAcimaMedido(ctx({ qtdFaturada: 100, qtdMedida: 100 }))).toBeNull();
  });

  it('sem boletim ou estorno', () => {
    expect(detectarQuantidadeAcimaMedido(ctx({ qtdFaturada: 120, boletim: false }))).toBeNull();
    expect(detectarQuantidadeAcimaMedido(ctx({ qtdFaturada: 120, tipo: 'ESTORNO' }))).toBeNull();
  });
});

describe('E5 detectarFaturaSemBoletim', () => {
  it('sem boletim', () => {
    const e = detectarFaturaSemBoletim(ctx({ boletim: false }));
    expect(e?.codigo).toBe('E5');
    expect(e?.gravidade).toBe('BAIXA');
    expect(e?.memoria.entradas.idBoletimRef).toBe('nulo');
    expect(e?.memoria.entradas.nrDocMiro).toBe('MIRO-1');
  });

  it('com boletim ou estorno', () => {
    expect(detectarFaturaSemBoletim(ctx({}))).toBeNull();
    expect(detectarFaturaSemBoletim(ctx({ boletim: false, tipo: 'ESTORNO' }))).toBeNull();
  });
});
