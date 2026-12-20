import { escopoDaRegional } from './escopo-da-regional';

describe('escopoDaRegional', () => {
  const auditor = { sub: 'a', papel: 'AUDITOR' as const, regional: 'Sul' };
  const gestor = { sub: 'g', papel: 'GESTOR' as const, regional: null };

  it('auditor sempre recebe a regional do token', () => {
    expect(escopoDaRegional(auditor)).toBe('Sul');
    expect(escopoDaRegional(auditor, 'Nordeste')).toBe('Sul');
  });

  it('gestor recebe o filtro opcional', () => {
    expect(escopoDaRegional(gestor)).toBeUndefined();
    expect(escopoDaRegional(gestor, 'Nordeste')).toBe('Nordeste');
  });

  it('auditor sem regional falha fechado', () => {
    expect(() => escopoDaRegional({ ...auditor, regional: null })).toThrow();
  });
});
