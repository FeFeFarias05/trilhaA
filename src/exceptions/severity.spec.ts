import { SEVERITY_BY_CODE } from './severity';

describe('SEVERITY_BY_CODE', () => {
  it('segue a tabela do plano', () => {
    expect(SEVERITY_BY_CODE).toEqual({
      E1: 'MEDIUM',
      E2: 'HIGH',
      E3: 'HIGH',
      E4: 'MEDIUM',
      E5: 'LOW',
      E6: 'MEDIUM',
      E7: 'HIGH',
      E8: 'MEDIUM',
    });
  });
});
