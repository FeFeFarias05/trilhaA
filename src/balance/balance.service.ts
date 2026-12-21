import { lockContracts } from '../prisma/locks';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { calculateEntries, CalculatedEntry } from './entries';

@Injectable()
export class BalanceService {
  constructor(private readonly prisma: PrismaService) {}

  async consolidate(
    contractCode: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{
    totalCeiling: Prisma.Decimal;
    consumed: Prisma.Decimal;
    entries: CalculatedEntry[];
  }> {
    if (!tx) {
      return this.prisma.$transaction(
        async (own) => {
          await lockContracts(own, [contractCode]);
          return this.consolidate(contractCode, own);
        },
        { timeout: 30000, maxWait: 10000 },
      );
    }
    await tx.$executeRaw`
          INSERT INTO audit.contract_balance (contract_code, total_ceiling, consumed, version)
          SELECT ${contractCode}, 0, 0, 0
          WHERE EXISTS (SELECT 1 FROM audit.contract WHERE contract_code = ${contractCode})
          ON CONFLICT (contract_code) DO NOTHING`;
    await tx.$queryRaw`
          SELECT contract_code FROM audit.contract_balance
          WHERE contract_code = ${contractCode} FOR UPDATE`;

    const contract = await tx.contract.findUnique({ where: { contractCode } });
    if (!contract) {
      throw new NotFoundException('contrato não encontrado');
    }
    const movements = await tx.invoiceMovement.findMany({ where: { contractCode } });
    const addenda = await tx.contractEvent.aggregate({
      where: { contractCode, type: 'FINANCIAL_ADDENDUM', status: 'APPROVED' },
      _sum: { amount: true },
    });

    const totalCeiling = contract.initialCeiling.plus(addenda._sum.amount ?? new Prisma.Decimal(0));
    const entries = calculateEntries(movements);
    const consumed = entries.at(-1)?.balanceAfter ?? new Prisma.Decimal(0);

    await tx.balanceEntry.deleteMany({ where: { contractCode } });
    await tx.balanceEntry.createMany({
      data: entries.map((l) => ({ contractCode, ...l })),
    });
    await tx.contractBalance.update({
      where: { contractCode },
      data: { totalCeiling, consumed, version: { increment: 1 } },
    });

    return { totalCeiling, consumed, entries };
  }
}
