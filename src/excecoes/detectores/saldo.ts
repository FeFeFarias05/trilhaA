import { Prisma } from '@prisma/client';
import { LancamentoCalculado } from '../../saldo/lancamentos';
import { GRAVIDADE_POR_CODIGO } from '../gravidade';
import { ExcecaoDetectada, MovimentoFaturaDado } from '../tipos';

const iso = (data: Date): string => data.toISOString().slice(0, 10);

export function detectarEstouroSaldo(
  tetoTotal: Prisma.Decimal,
  movimentos: MovimentoFaturaDado[],
  lancamentos: LancamentoCalculado[],
): ExcecaoDetectada[] {
  const porId = new Map(movimentos.map((m) => [m.id, m]));
  const resultado: ExcecaoDetectada[] = [];
  for (const lancamento of [...lancamentos].sort((a, b) => a.ordem - b.ordem)) {
    const movimento = porId.get(lancamento.idMovimento);
    if (!movimento || movimento.tpMovimento !== 'FATURA') continue;
    if (!lancamento.saldoApos.greaterThan(tetoTotal)) continue;
    const excesso = lancamento.saldoApos.minus(tetoTotal);
    resultado.push({
      codigo: 'E3',
      gravidade: GRAVIDADE_POR_CODIGO.E3,
      idMovimento: movimento.id,
      sentido: 'A_MAIOR',
      valorCobrado: movimento.vlTotalMovimento,
      valorDevido: null,
      diferenca: excesso,
      memoria: {
        regra: 'Saldo contratual acumulado acima do teto total do contrato',
        entradas: {
          tetoTotal: tetoTotal.toFixed(2),
          saldoApos: lancamento.saldoApos.toFixed(2),
          ordem: String(lancamento.ordem),
          dtEmissaoNf: iso(movimento.dtEmissaoNf),
          vlTotalMovimento: movimento.vlTotalMovimento.toFixed(2),
        },
        passos: [
          `Saldo acumulado após a nota (ordem ${lancamento.ordem}): ${lancamento.saldoApos.toFixed(2)}`,
          `Teto total do contrato: ${tetoTotal.toFixed(2)}`,
          `Excesso sobre o teto: ${excesso.toFixed(2)}`,
        ],
        resultado: `Saldo excede o teto em ${excesso.toFixed(2)}`,
      },
    });
  }
  return resultado;
}

export function detectarEstornoInconsistente(
  movimentos: MovimentoFaturaDado[],
): ExcecaoDetectada[] {
  const grupos = new Map<string, MovimentoFaturaDado[]>();
  for (const m of movimentos) {
    const chave = JSON.stringify([m.cdContrato, m.nrDocMiro]);
    grupos.set(chave, [...(grupos.get(chave) ?? []), m]);
  }
  const soma = (lista: MovimentoFaturaDado[]): Prisma.Decimal =>
    lista.reduce((acc, m) => acc.plus(m.vlTotalMovimento), new Prisma.Decimal(0));
  const resultado: ExcecaoDetectada[] = [];
  for (const grupo of grupos.values()) {
    const faturas = grupo.filter((m) => m.tpMovimento === 'FATURA');
    const estornos = grupo.filter((m) => m.tpMovimento === 'ESTORNO');
    const somaFaturas = soma(faturas);
    const somaEstornos = soma(estornos);
    const semFatura = faturas.length === 0;
    if (!semFatura && !somaEstornos.greaterThan(somaFaturas)) continue;
    const motivo = semFatura
      ? 'sem fatura original no documento'
      : 'estornos somam mais que as faturas do documento';
    for (const estorno of estornos) {
      const diferenca = semFatura ? estorno.vlTotalMovimento : somaEstornos.minus(somaFaturas);
      resultado.push({
        codigo: 'E6',
        gravidade: GRAVIDADE_POR_CODIGO.E6,
        idMovimento: estorno.id,
        sentido: null,
        valorCobrado: estorno.vlTotalMovimento,
        valorDevido: somaFaturas,
        diferenca,
        memoria: {
          regra: 'Estorno inconsistente com as faturas do mesmo documento e contrato',
          entradas: {
            nrDocMiro: estorno.nrDocMiro,
            cdContrato: estorno.cdContrato,
            somaFaturas: somaFaturas.toFixed(2),
            somaEstornos: somaEstornos.toFixed(2),
            motivo,
          },
          passos: [
            `Soma das faturas do documento: ${somaFaturas.toFixed(2)}`,
            `Soma dos estornos do documento: ${somaEstornos.toFixed(2)}`,
            `Motivo: ${motivo}`,
          ],
          resultado: `Estorno inconsistente: ${motivo}`,
        },
      });
    }
  }
  return resultado.sort((a, b) => a.idMovimento - b.idMovimento);
}
