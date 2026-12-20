export interface EventoVigencia {
  tipo: 'ADITIVO_FINANCEIRO' | 'PRORROGACAO' | 'SUSPENSAO' | 'ENCERRAMENTO_ANTECIPADO';
  status: 'SUGERIDO' | 'APROVADO' | 'REJEITADO';
  dtInicio: Date | null;
  dtFim: Date | null;
}

type MotivoInvalido = 'ANTES_DO_INICIO' | 'APOS_FIM' | 'SUSPENSO' | 'APOS_CORTE';

function aprovados(eventos: EventoVigencia[], tipo: EventoVigencia['tipo']): EventoVigencia[] {
  return eventos.filter((e) => e.tipo === tipo && e.status === 'APROVADO');
}

function tempos(eventos: EventoVigencia[]): number[] {
  return eventos.flatMap((e) => (e.dtFim ? [e.dtFim.getTime()] : []));
}

export function dataCorte(eventos: EventoVigencia[]): Date | null {
  const fins = tempos(aprovados(eventos, 'ENCERRAMENTO_ANTECIPADO'));
  return fins.length ? new Date(Math.min(...fins)) : null;
}

export function avaliarVigencia(
  janela: { dtInicio: Date; dtFimOriginal: Date; eventos: EventoVigencia[] },
  dataExecucao: Date,
): { vigente: true } | { vigente: false; motivo: MotivoInvalido } {
  const t = dataExecucao.getTime();
  const corte = dataCorte(janela.eventos);
  const fimEfetivo = Math.max(
    janela.dtFimOriginal.getTime(),
    ...tempos(aprovados(janela.eventos, 'PRORROGACAO')),
  );
  const suspenso = aprovados(janela.eventos, 'SUSPENSAO').some(
    (e) => e.dtInicio && e.dtFim && e.dtInicio.getTime() <= t && t <= e.dtFim.getTime(),
  );

  if (t < janela.dtInicio.getTime()) return { vigente: false, motivo: 'ANTES_DO_INICIO' };
  if (corte && t > corte.getTime()) return { vigente: false, motivo: 'APOS_CORTE' };
  if (t > fimEfetivo) return { vigente: false, motivo: 'APOS_FIM' };
  if (suspenso) return { vigente: false, motivo: 'SUSPENSO' };
  return { vigente: true };
}
