import { GRAVIDADE_POR_CODIGO } from './gravidade';

describe('GRAVIDADE_POR_CODIGO', () => {
  it('segue a tabela do plano', () => {
    expect(GRAVIDADE_POR_CODIGO).toEqual({
      E1: 'MEDIA',
      E2: 'ALTA',
      E3: 'ALTA',
      E4: 'MEDIA',
      E5: 'BAIXA',
      E6: 'MEDIA',
      E7: 'ALTA',
      E8: 'MEDIA',
    });
  });
});
