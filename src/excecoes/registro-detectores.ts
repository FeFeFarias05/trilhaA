import { Injectable } from '@nestjs/common';
import { DetectorContrato, DetectorMovimento } from './detector';
import {
  detectarFaturaSemBoletim,
  detectarPrecoDivergente,
  detectarQuantidadeAcimaMedido,
  detectarSlaAbaixoMeta,
} from './detectores/item';
import { detectarEstornoInconsistente, detectarEstouroSaldo } from './detectores/saldo';
import { detectarForaVigencia, detectarResidualForaDoPrazo } from './detectores/vigencia';

const movimento = (detectar: DetectorMovimento['detectar']): DetectorMovimento => ({
  tipo: 'MOVIMENTO',
  detectar,
});

const COMUNS_MOVIMENTO: DetectorMovimento[] = [
  movimento(detectarPrecoDivergente),
  movimento(detectarSlaAbaixoMeta),
  movimento(detectarQuantidadeAcimaMedido),
  movimento(detectarFaturaSemBoletim),
  movimento(detectarForaVigencia),
  movimento(detectarResidualForaDoPrazo),
];

const COMUNS_CONTRATO: DetectorContrato[] = [
  {
    tipo: 'CONTRATO',
    detectar: (ctx) => detectarEstouroSaldo(ctx.tetoTotal, ctx.movimentos, ctx.lancamentos),
  },
  {
    tipo: 'CONTRATO',
    detectar: (ctx) => detectarEstornoInconsistente(ctx.movimentos),
  },
];

@Injectable()
export class RegistroDetectores {
  private readonly extras = new Map<string, (DetectorMovimento | DetectorContrato)[]>();

  registrar(cdCategoria: string, detector: DetectorMovimento | DetectorContrato): void {
    this.extras.set(cdCategoria, [...(this.extras.get(cdCategoria) ?? []), detector]);
  }

  detectoresDe(cdCategoria: string): {
    movimento: DetectorMovimento[];
    contrato: DetectorContrato[];
  } {
    const extras = this.extras.get(cdCategoria) ?? [];
    return {
      movimento: [
        ...COMUNS_MOVIMENTO,
        ...extras.filter((d): d is DetectorMovimento => d.tipo === 'MOVIMENTO'),
      ],
      contrato: [...COMUNS_CONTRATO, ...extras.filter((d): d is DetectorContrato => d.tipo === 'CONTRATO')],
    };
  }
}
