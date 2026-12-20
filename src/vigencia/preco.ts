export function precoVigente<
  T extends { cdItemServico: string; dtInicioVigencia: Date; dtFimVigencia: Date | null },
>(precos: T[], cdItemServico: string, dataExecucao: Date): T | null {
  const t = dataExecucao.getTime();
  let melhor: T | null = null;
  for (const p of precos) {
    if (p.cdItemServico !== cdItemServico) continue;
    if (p.dtInicioVigencia.getTime() > t) continue;
    if (p.dtFimVigencia !== null && p.dtFimVigencia.getTime() < t) continue;
    if (melhor === null || p.dtInicioVigencia.getTime() > melhor.dtInicioVigencia.getTime()) {
      melhor = p;
    }
  }
  return melhor;
}
