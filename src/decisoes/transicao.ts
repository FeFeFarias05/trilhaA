import { DecisaoAuditor, MotivoRejeicao, StatusExcecao } from '@prisma/client';

export interface PedidoDecisao {
  acao: DecisaoAuditor;
  statusEsperado: StatusExcecao;
  motivo?: MotivoRejeicao;
  comentario?: string;
}

export const COMENTARIO_MIN = 10;
export const COMENTARIO_MAX = 500;

const DESTINO: Record<DecisaoAuditor, { de: StatusExcecao[]; para: StatusExcecao }> = {
  APROVAR: { de: ['ABERTA'], para: 'APROVADA' },
  REJEITAR: { de: ['ABERTA'], para: 'REJEITADA' },
  REABRIR: { de: ['APROVADA', 'REJEITADA'], para: 'ABERTA' },
};

export function erroDeFormato({ acao, motivo, comentario }: PedidoDecisao): string | null {
  const tamanho = comentario?.trim().length ?? 0;
  if (comentario !== undefined && comentario.length > COMENTARIO_MAX) {
    return `comentário deve ter até ${COMENTARIO_MAX} caracteres`;
  }
  if (acao === 'REJEITAR' && motivo === undefined) {
    return 'motivo é obrigatório ao rejeitar';
  }
  if (acao !== 'REJEITAR' && motivo !== undefined) {
    return 'motivo só é aceito ao rejeitar';
  }
  if (acao !== 'APROVAR' && tamanho < COMENTARIO_MIN) {
    return `comentário deve ter de ${COMENTARIO_MIN} a ${COMENTARIO_MAX} caracteres`;
  }
  return null;
}

export function proximoStatus(acao: DecisaoAuditor, atual: StatusExcecao): StatusExcecao | null {
  const regra = DESTINO[acao];
  return regra.de.includes(atual) ? regra.para : null;
}
