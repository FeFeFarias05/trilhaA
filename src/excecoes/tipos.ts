import { Prisma } from '@prisma/client';
import { RegrasCategoria } from '../dominio/regras-categoria';
import { avaliarVigencia } from '../vigencia/vigencia';

export type CodigoExcecao = 'E1' | 'E2' | 'E3' | 'E4' | 'E5' | 'E6' | 'E7' | 'E8';
export type Gravidade = 'ALTA' | 'MEDIA' | 'BAIXA';
export type Sentido = 'A_MAIOR' | 'A_MENOR';

export interface MemoriaCalculo {
  regra: string;
  entradas: Record<string, string>;
  passos: string[];
  resultado: string;
}

export interface ExcecaoDetectada {
  codigo: CodigoExcecao;
  gravidade: Gravidade;
  idMovimento: number;
  sentido: Sentido | null;
  valorCobrado: Prisma.Decimal | null;
  valorDevido: Prisma.Decimal | null;
  diferenca: Prisma.Decimal | null;
  memoria: MemoriaCalculo;
}

export interface MovimentoFaturaDado {
  id: number;
  nrDocMiro: string;
  cdContrato: string;
  idBoletimRef: string | null;
  tpMovimento: 'FATURA' | 'ESTORNO';
  dtEmissaoNf: Date;
  qtdFaturada: Prisma.Decimal;
  vlUnitarioCobrado: Prisma.Decimal;
  vlTotalMovimento: Prisma.Decimal;
}

export interface MedicaoDado {
  idBoletim: string;
  cdItemServico: string;
  dtExecucaoServico: Date;
  qtdMedida: Prisma.Decimal;
  pctSlaAtingido: Prisma.Decimal;
}

export interface ContextoMovimento {
  movimento: MovimentoFaturaDado;
  boletim: MedicaoDado | null;
  precoVigente: Prisma.Decimal | null;
  regras: RegrasCategoria;
  janela: Parameters<typeof avaliarVigencia>[0];
  corte: Date | null;
}
