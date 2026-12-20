import { TipoEvento } from '@prisma/client';

export interface Sugestao {
  tipo: TipoEvento;
  dtInicio: string | null;
  dtFim: string | null;
  valor: string | null;
  trecho: string;
}

export const TIPOS: readonly TipoEvento[] = [
  'SUSPENSAO',
  'PRORROGACAO',
  'ENCERRAMENTO_ANTECIPADO',
  'ADITIVO_FINANCEIRO',
];

export type MotivoDescarte =
  'FORMATO' | 'DATAS_INVALIDAS' | 'TRECHO_AUSENTE' | 'TIPO_FORA_DO_TRECHO' | 'DADO_FORA_DO_TRECHO' | 'REPETIDO';

export class FalhaExtracao extends Error {
  constructor(readonly codigo: string) {
    super(codigo);
  }
}
