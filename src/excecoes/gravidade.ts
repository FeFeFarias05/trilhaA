import { CodigoExcecao, Gravidade } from './tipos';

export const GRAVIDADE_POR_CODIGO: Record<CodigoExcecao, Gravidade> = {
  E1: 'MEDIA',
  E2: 'ALTA',
  E3: 'ALTA',
  E4: 'MEDIA',
  E5: 'BAIXA',
  E6: 'MEDIA',
  E7: 'ALTA',
  E8: 'MEDIA',
};
