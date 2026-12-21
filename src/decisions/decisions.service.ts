import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockContracts, withRetry } from '../prisma/locks';
import { formatError, DecisionRequest, nextStatus } from './transition';

const MAX_ID = 2147483647;
const MAX_DURATION_MS = 35000;

const notFound = () => new NotFoundException('exceção não encontrada');

const publicDecision = (d: {
  decision: string;
  reason: string | null;
  comment: string | null;
  decider: string;
  decidedAt: Date;
}) => ({ action: d.decision, reason: d.reason, comment: d.comment, decider: d.decider, decidedAt: d.decidedAt });

@Injectable()
export class DecisionsService {
  constructor(private readonly prisma: PrismaService) {}

  async decide(id: number, request: DecisionRequest, decider: string, region?: string) {
    const error = formatError(request);
    if (error) throw new BadRequestException(error);
    return withRetry(() =>
      this.prisma.$transaction(
        async (tx) => {
          const exception = await this.findException(tx, id, region);
          await lockContracts(tx, [exception.contractCode]);
          const status = nextStatus(request.action, request.expectedStatus);
          if (status === null) throw new ConflictException('a ação não vale para o status atual');
          const { count } = await tx.exception.updateMany({
            where: { id, status: request.expectedStatus },
            data: { status },
          });
          if (count === 0) {
            if (!(await tx.exception.findUnique({ where: { id }, select: { id: true } }))) throw notFound();
            throw new ConflictException('a exceção mudou desde a última leitura');
          }
          const decision = await tx.exceptionDecision.create({
            data: {
              exceptionId: id,
              decider,
              decision: request.action,
              reason: request.reason ?? null,
              comment: request.comment?.trim() || null,
            },
          });
          return { id, regionCode: exception.contract.regionCode, status, decision: publicDecision(decision) };
        },
        { timeout: MAX_DURATION_MS, maxWait: 10000 },
      ),
    );
  }

  async history(id: number, region?: string) {
    const exception = await this.findException(this.prisma, id, region);
    const decisions = await this.prisma.exceptionDecision.findMany({
      where: { exceptionId: id },
      orderBy: { id: 'asc' },
    });
    return {
      id,
      regionCode: exception.contract.regionCode,
      status: exception.status,
      decisions: decisions.map(publicDecision),
    };
  }

  private async findException(tx: Prisma.TransactionClient, id: number, region?: string) {
    if (!Number.isInteger(id) || id < 1 || id > MAX_ID) throw notFound();
    const exception = await tx.exception.findFirst({
      where: { id, ...(region !== undefined && { contract: { regionCode: region } }) },
      include: { contract: { select: { regionCode: true } } },
    });
    if (!exception) throw notFound();
    return exception;
  }
}
