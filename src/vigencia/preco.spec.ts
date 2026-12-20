import { precoVigente } from './preco';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const precos = [
  { cdItemServico: 'A', dtInicioVigencia: d('2026-01-01'), dtFimVigencia: d('2026-04-30'), valor: 10 },
  { cdItemServico: 'A', dtInicioVigencia: d('2026-05-01'), dtFimVigencia: null, valor: 11 },
  { cdItemServico: 'B', dtInicioVigencia: d('2026-01-01'), dtFimVigencia: null, valor: 99 },
];

describe('precoVigente', () => {
  it('resolve o preço pela data de execução', () => {
    expect(precoVigente(precos, 'A', d('2026-04-15'))?.valor).toBe(10);
    expect(precoVigente(precos, 'A', d('2026-04-30'))?.valor).toBe(10);
    expect(precoVigente(precos, 'A', d('2026-05-01'))?.valor).toBe(11);
  });

  it('aceita fim nulo como aberto', () => {
    expect(precoVigente(precos, 'A', d('2026-12-31'))?.valor).toBe(11);
  });

  it('devolve null antes do primeiro preço', () => {
    expect(precoVigente(precos, 'A', d('2025-12-31'))).toBeNull();
  });

  it('devolve null para item sem preço', () => {
    expect(precoVigente(precos, 'Z', d('2026-02-01'))).toBeNull();
  });

  it('com o mesmo início vale o primeiro do array', () => {
    const iguais = [
      { cdItemServico: 'A', dtInicioVigencia: d('2026-03-01'), dtFimVigencia: null, valor: 7 },
      { cdItemServico: 'A', dtInicioVigencia: d('2026-03-01'), dtFimVigencia: null, valor: 8 },
    ];
    expect(precoVigente(iguais, 'A', d('2026-04-01'))?.valor).toBe(7);
  });

  it('em sobreposição vale o de maior início', () => {
    const sobrepostos = [
      { cdItemServico: 'A', dtInicioVigencia: d('2026-01-01'), dtFimVigencia: null, valor: 1 },
      { cdItemServico: 'A', dtInicioVigencia: d('2026-03-01'), dtFimVigencia: null, valor: 2 },
    ];
    expect(precoVigente(sobrepostos, 'A', d('2026-04-01'))?.valor).toBe(2);
  });
});
