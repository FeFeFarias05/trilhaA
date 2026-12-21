import { regionScope } from './region-scope';

describe('regionScope', () => {
  const auditor = { sub: 'a', role: 'AUDITOR' as const, region: 'Sul' };
  const manager = { sub: 'g', role: 'MANAGER' as const, region: null };

  it('auditor sempre recebe a regional do token', () => {
    expect(regionScope(auditor)).toBe('Sul');
    expect(regionScope(auditor, 'Nordeste')).toBe('Sul');
  });

  it('gestor recebe o filtro opcional', () => {
    expect(regionScope(manager)).toBeUndefined();
    expect(regionScope(manager, 'Nordeste')).toBe('Nordeste');
  });

  it('auditor sem regional falha fechado', () => {
    expect(() => regionScope({ ...auditor, region: null })).toThrow();
  });
});
