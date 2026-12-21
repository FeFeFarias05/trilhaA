import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ContractEvent, EventStatus } from '@prisma/client';
import { COMMENT_MAX, COMMENT_MIN } from '../decisions/transition';
import { AuditService } from '../exceptions/audit.service';
import { money } from '../exceptions/public-exception';
import { PrismaService } from '../prisma/prisma.service';
import { lockContracts, withRetry } from '../prisma/locks';
import { DecideSuggestionDto } from './decide-suggestion.dto';

const MAX_ID = 2147483647;

const TRANSITIONS: Record<DecideSuggestionDto['action'], { from: EventStatus[]; to: EventStatus }> = {
  APPROVE: { from: ['SUGGESTED'], to: 'APPROVED' },
  REJECT: { from: ['SUGGESTED'], to: 'REJECTED' },
  REOPEN: { from: ['APPROVED', 'REJECTED'], to: 'SUGGESTED' },
};

const STATUS_NAME: Record<EventStatus, string> = {
  SUGGESTED: 'pendente',
  APPROVED: 'aprovada',
  REJECTED: 'rejeitada',
  OBSOLETE: 'obsoleta',
};

const ACTION_NAME: Record<DecideSuggestionDto['action'], string> = {
  APPROVE: 'aprovar',
  REJECT: 'rejeitar',
  REOPEN: 'reabrir',
};

const day = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

const notFound = () => new NotFoundException('sugestão não encontrada');

const publicSuggestion = (
  e: ContractEvent & { contract: { regionCode: string }; document: { fileName: string } | null },
) => ({
  id: e.id,
  contractCode: e.contractCode,
  regionCode: e.contract.regionCode,
  type: e.type,
  startDate: day(e.startDate),
  endDate: day(e.endDate),
  amount: money(e.amount),
  literalExcerpt: e.literalExcerpt,
  fileName: e.document?.fileName ?? null,
  extractionSource: e.extractionSource,
  status: e.status,
  decidedBy: e.decidedBy,
  decidedAt: e.decidedAt,
  rejectionReason: e.rejectionReason,
  decisionComment: e.decisionComment,
});

const withRelations = { contract: { select: { regionCode: true } }, document: { select: { fileName: true } } } as const;

export function requestError({ action, reason, comment }: DecideSuggestionDto): string | null {
  const size = comment?.trim().length ?? 0;
  if (action === 'REJECT' && !reason) return 'rejeitar exige motivo';
  if (action !== 'REJECT' && reason) return 'motivo só é aceito ao rejeitar';
  if (action === 'REOPEN' && (size < COMMENT_MIN || size > COMMENT_MAX)) {
    return `reabrir exige justificativa de ${COMMENT_MIN} a ${COMMENT_MAX} caracteres`;
  }
  return null;
}

@Injectable()
export class SuggestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(region?: string, state: 'PENDING' | 'DECIDED' = 'PENDING') {
    const rows = await this.prisma.contractEvent.findMany({
      where: {
        source: 'AI',
        status: state === 'PENDING' ? 'SUGGESTED' : { in: ['APPROVED', 'REJECTED'] },
        ...(region !== undefined && { contract: { regionCode: region } }),
      },
      include: withRelations,
      orderBy: { id: 'asc' },
    });
    return rows.map(publicSuggestion);
  }

  async history(id: number, region?: string) {
    await this.locate(id, region);
    const suggestion = await this.prisma.contractEvent.findUniqueOrThrow({
      where: { id },
      select: { status: true, contract: { select: { regionCode: true } } },
    });
    const decisions = await this.prisma.suggestionDecision.findMany({ where: { eventId: id }, orderBy: { id: 'asc' } });
    return {
      id,
      regionCode: suggestion.contract.regionCode,
      status: suggestion.status,
      decisions: decisions.map(({ decision, reason, comment, decider, decidedAt }) => ({
        action: decision,
        reason,
        comment,
        decider,
        decidedAt,
      })),
    };
  }

  async decide(id: number, request: DecideSuggestionDto, decider: string, region?: string) {
    const error = requestError(request);
    if (error) throw new BadRequestException(error);
    const { contractCode } = await this.locate(id, region);
    const comment = request.comment?.trim() || null;
    const { previous, decided } = await withRetry(() =>
      this.prisma.$transaction(async (tx) => {
        await lockContracts(tx, [contractCode]);
        const { status: current } = await tx.contractEvent.findUniqueOrThrow({
          where: { id },
          select: { status: true },
        });
        const rule = TRANSITIONS[request.action];
        if (!rule.from.includes(current))
          throw new ConflictException(
            `não é possível ${ACTION_NAME[request.action]} uma sugestão ${STATUS_NAME[current]}`,
          );
        const reopening = request.action === 'REOPEN';
        const { count } = await tx.contractEvent.updateMany({
          where: { id, status: current },
          data: {
            status: rule.to,
            decidedBy: reopening ? null : decider,
            decidedAt: reopening ? null : new Date(),
            rejectionReason: request.reason ?? null,
            decisionComment: reopening ? null : comment,
          },
        });
        if (count === 0) throw new ConflictException('a sugestão mudou durante a decisão');
        await tx.suggestionDecision.create({
          data: { eventId: id, decider, decision: request.action, reason: request.reason ?? null, comment },
        });
        return {
          previous: current,
          decided: await tx.contractEvent.findUniqueOrThrow({ where: { id }, include: withRelations }),
        };
      }),
    );
    if (request.action === 'APPROVE' || previous === 'APPROVED') await this.auditService.audit(contractCode);
    return publicSuggestion(decided);
  }

  private async locate(id: number, region?: string): Promise<{ contractCode: string }> {
    if (!Number.isInteger(id) || id < 1 || id > MAX_ID) throw notFound();
    const suggestion = await this.prisma.contractEvent.findFirst({
      where: { id, source: 'AI', ...(region !== undefined && { contract: { regionCode: region } }) },
      select: { contractCode: true },
    });
    if (!suggestion) throw notFound();
    return suggestion;
  }
}
