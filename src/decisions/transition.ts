import { AuditorDecision, RejectionReason, ExceptionStatus } from '@prisma/client';

export interface DecisionRequest {
  action: AuditorDecision;
  expectedStatus: ExceptionStatus;
  reason?: RejectionReason;
  comment?: string;
}

export const COMMENT_MIN = 10;
export const COMMENT_MAX = 500;

const TRANSITIONS: Record<AuditorDecision, { from: ExceptionStatus[]; to: ExceptionStatus }> = {
  APPROVE: { from: ['OPEN'], to: 'APPROVED' },
  REJECT: { from: ['OPEN'], to: 'REJECTED' },
  REOPEN: { from: ['APPROVED', 'REJECTED'], to: 'OPEN' },
};

export function formatError({ action, reason, comment }: DecisionRequest): string | null {
  const size = comment?.trim().length ?? 0;
  if (comment !== undefined && comment.length > COMMENT_MAX) {
    return `comentário deve ter até ${COMMENT_MAX} caracteres`;
  }
  if (action === 'REJECT' && reason === undefined) {
    return 'motivo é obrigatório ao rejeitar';
  }
  if (action !== 'REJECT' && reason !== undefined) {
    return 'motivo só é aceito ao rejeitar';
  }
  if (action !== 'APPROVE' && size < COMMENT_MIN) {
    return `comentário deve ter de ${COMMENT_MIN} a ${COMMENT_MAX} caracteres`;
  }
  return null;
}

export function nextStatus(action: AuditorDecision, current: ExceptionStatus): ExceptionStatus | null {
  const rule = TRANSITIONS[action];
  return rule.from.includes(current) ? rule.to : null;
}
