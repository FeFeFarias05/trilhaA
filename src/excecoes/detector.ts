import { Prisma } from '@prisma/client';
import { LancamentoCalculado } from '../saldo/lancamentos';
import { ContextoMovimento, ExcecaoDetectada, MovimentoFaturaDado } from './tipos';

export interface ContextoContrato {
  tetoTotal: Prisma.Decimal;
  movimentos: MovimentoFaturaDado[];
  lancamentos: LancamentoCalculado[];
}

export interface DetectorMovimento {
  tipo: 'MOVIMENTO';
  detectar(ctx: ContextoMovimento): ExcecaoDetectada | null;
}

export interface DetectorContrato {
  tipo: 'CONTRATO';
  detectar(ctx: ContextoContrato): ExcecaoDetectada[];
}
