import { Prisma } from '@prisma/client';
import { resolverRegras } from './regras-categoria';

const D = (v: string | number) => new Prisma.Decimal(v);

const config = (regraDescontoSla = 'PROPORCIONAL', regraArredondamento = 'MEIO_PARA_CIMA') => ({
  slaMetaPct: D(98),
  regraDescontoSla,
  regraArredondamento,
  prazoResidualDias: 30,
});

describe('resolverRegras', () => {
  const regras = resolverRegras(config());

  it('aplica desconto proporcional ao SLA', () => {
    const v = regras.valorDevido(D(10000), D(93));
    expect(v.arredondado.toFixed(2)).toBe('9489.80');
    expect(v.exato.toString().startsWith('9489.7959')).toBe(true);
  });

  it.each([98, 100])('SLA %d não passa de 100% da base', (sla) => {
    expect(regras.valorDevido(D(10000), D(sla)).arredondado.toFixed(2)).toBe('10000.00');
  });

  it('SLA zero e SLA negativo dão valor devido zero', () => {
    expect(regras.valorDevido(D(10000), D(0)).arredondado.toFixed(2)).toBe('0.00');
    expect(regras.valorDevido(D(10000), D(-5)).arredondado.toFixed(2)).toBe('0.00');
  });

  it.each([0, -1])('rejeita meta de SLA %d', (meta) => {
    expect(() => resolverRegras({ ...config(), slaMetaPct: D(meta) })).toThrow('Meta de SLA');
  });

  it('expõe meta e prazo residual', () => {
    expect(regras.slaMetaPct.toString()).toBe('98');
    expect(regras.prazoResidualDias).toBe(30);
  });

  it('rejeita desconto desconhecido citando o nome', () => {
    expect(() => resolverRegras(config('FAIXAS'))).toThrow('FAIXAS');
  });

  it('rejeita arredondamento desconhecido citando o nome', () => {
    expect(() => resolverRegras(config('PROPORCIONAL', 'TRUNCAR'))).toThrow('TRUNCAR');
  });
});
