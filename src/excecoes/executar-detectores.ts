import { ContextoContrato, DetectorContrato, DetectorMovimento } from './detector';
import { ContextoMovimento, ExcecaoDetectada } from './tipos';

export function executarDetectores(
  contextos: ContextoMovimento[],
  ctxContrato: ContextoContrato,
  detectores: { movimento: DetectorMovimento[]; contrato: DetectorContrato[] },
): ExcecaoDetectada[] {
  const excecoes: ExcecaoDetectada[] = [];
  for (const ctx of contextos) {
    for (const detector of detectores.movimento) {
      const detectada = detector.detectar(ctx);
      if (detectada) excecoes.push(detectada);
    }
  }
  for (const detector of detectores.contrato) excecoes.push(...detector.detectar(ctxContrato));
  return excecoes;
}
