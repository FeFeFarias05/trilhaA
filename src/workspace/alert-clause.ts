import { ExceptionCode } from '@prisma/client';

export interface SourceClause {
  type: 'TERM' | 'PRICE' | 'SLA' | 'CEILING';
  addendumNumber: string | null;
  text: string;
  fileName: string;
}

export interface SourceEvent {
  type: 'FINANCIAL_ADDENDUM' | 'EXTENSION' | 'SUSPENSION' | 'EARLY_TERMINATION';
  status: 'SUGGESTED' | 'APPROVED' | 'REJECTED' | 'OBSOLETE';
  startDate: Date | null;
  endDate: Date | null;
  literalExcerpt: string | null;
  fileName: string | null;
}

export interface ShownClause {
  type: string;
  text: string;
  fileName: string | null;
}

export type ClauseResult = { clause: ShownClause; noClauseReason: null } | { clause: null; noClauseReason: string };

export const OPERATIONAL_RULE_WITHOUT_CLAUSE = 'regra operacional, sem cláusula contratual específica';
export const CLAUSE_NOT_FOUND = 'cláusula não encontrada';

const orNotFound = (c: ShownClause | undefined | null): ClauseResult =>
  c ? { clause: c, noClauseReason: null } : { clause: null, noClauseReason: CLAUSE_NOT_FOUND };

function fromContract(
  clauses: SourceClause[],
  type: SourceClause['type'],
  addendumNumber: string | null = null,
): ShownClause | undefined {
  const found = clauses.find((c) => c.type === type && c.addendumNumber === addendumNumber);
  return found && { type: found.type, text: found.text, fileName: found.fileName };
}

function cutoffTermination(events: SourceEvent[]): ShownClause | undefined {
  const approved = events.filter((e) => e.type === 'EARLY_TERMINATION' && e.status === 'APPROVED' && e.endDate);
  const cutoff = Math.min(...approved.map((e) => e.endDate?.getTime() ?? Number.POSITIVE_INFINITY));
  const event = approved.find((e) => e.endDate?.getTime() === cutoff && e.literalExcerpt);
  return event?.literalExcerpt ? { type: event.type, text: event.literalExcerpt, fileName: event.fileName } : undefined;
}

function fromEvent(
  events: SourceEvent[],
  type: SourceEvent['type'],
  covers: (e: SourceEvent) => boolean = () => true,
): ShownClause | undefined {
  const event = events.find((e) => e.type === type && e.status === 'APPROVED' && e.literalExcerpt && covers(e));
  return event?.literalExcerpt ? { type, text: event.literalExcerpt, fileName: event.fileName } : undefined;
}

export function clauseForAlert(input: {
  code: ExceptionCode;
  reason: string | null;
  serviceDate: Date | null;
  currentPrice: { sourceAddendumNumber: string | null } | null;
  clauses: SourceClause[];
  events: SourceEvent[];
}): ClauseResult {
  const { code, reason, serviceDate, clauses, events } = input;
  switch (code) {
    case 'E1':
      return orNotFound(input.currentPrice && fromContract(clauses, 'PRICE', input.currentPrice.sourceAddendumNumber));
    case 'E3':
      return orNotFound(fromContract(clauses, 'CEILING'));
    case 'E4':
      return orNotFound(fromContract(clauses, 'SLA'));
    case 'E8':
      return orNotFound(cutoffTermination(events));
    case 'E2':
      if (reason === 'SUSPENDED' && serviceDate) {
        const t = serviceDate.getTime();
        return orNotFound(
          fromEvent(
            events,
            'SUSPENSION',
            (e) => e.startDate !== null && e.endDate !== null && e.startDate.getTime() <= t && t <= e.endDate.getTime(),
          ),
        );
      }
      if (reason === 'AFTER_CUTOFF') return orNotFound(cutoffTermination(events));
      if (reason === 'AFTER_END' || reason === 'BEFORE_START') return orNotFound(fromContract(clauses, 'TERM'));
      return orNotFound(undefined);
    default:
      return { clause: null, noClauseReason: OPERATIONAL_RULE_WITHOUT_CLAUSE };
  }
}
