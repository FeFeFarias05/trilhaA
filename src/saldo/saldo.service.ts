import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { calcularLancamentos, LancamentoCalculado } from './lancamentos';

@Injectable()
export class SaldoService {
  constructor(private readonly prisma: PrismaService) {}

  consolidar(cdContrato: string): Promise<{
    tetoTotal: Prisma.Decimal;
    consumido: Prisma.Decimal;
    lancamentos: LancamentoCalculado[];
  }> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          INSERT INTO auditoria.saldo_contrato (cd_contrato, teto_total, consumido, versao)
          SELECT ${cdContrato}, 0, 0, 0
          WHERE EXISTS (SELECT 1 FROM auditoria.contrato WHERE cd_contrato = ${cdContrato})
          ON CONFLICT (cd_contrato) DO NOTHING`;
        await tx.$queryRaw`
          SELECT cd_contrato FROM auditoria.saldo_contrato
          WHERE cd_contrato = ${cdContrato} FOR UPDATE`;

        const contrato = await tx.contrato.findUnique({ where: { cdContrato } });
        if (!contrato) {
          throw new NotFoundException('contrato não encontrado');
        }
        const movimentos = await tx.movimentoFatura.findMany({ where: { cdContrato } });
        const aditivos = await tx.eventoContratual.aggregate({
          where: { cdContrato, tipo: 'ADITIVO_FINANCEIRO', status: 'APROVADO' },
          _sum: { valor: true },
        });

        const tetoTotal = contrato.vlTetoInicial.plus(aditivos._sum.valor ?? new Prisma.Decimal(0));
        const lancamentos = calcularLancamentos(movimentos);
        const consumido = lancamentos.at(-1)?.saldoApos ?? new Prisma.Decimal(0);

        await tx.lancamentoSaldo.deleteMany({ where: { cdContrato } });
        await tx.lancamentoSaldo.createMany({
          data: lancamentos.map((l) => ({ cdContrato, ...l })),
        });
        await tx.saldoContrato.update({
          where: { cdContrato },
          data: { tetoTotal, consumido, versao: { increment: 1 } },
        });

        return { tetoTotal, consumido, lancamentos };
      },
      { timeout: 30000, maxWait: 10000 },
    );
  }
}
