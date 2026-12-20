import { avaliarVigencia } from '../../vigencia/vigencia';
import { GRAVIDADE_POR_CODIGO } from '../gravidade';
import { ContextoMovimento, ExcecaoDetectada } from '../tipos';

const DIA_MS = 24 * 60 * 60 * 1000;

const iso = (data: Date): string => data.toISOString().slice(0, 10);

const DESCRICAO_MOTIVO = {
  ANTES_DO_INICIO: 'a execução ocorreu antes do início da vigência do contrato',
  APOS_FIM: 'a execução ocorreu após o fim da vigência do contrato',
  SUSPENSO: 'a execução ocorreu durante uma suspensão aprovada do contrato',
  APOS_CORTE: 'a execução ocorreu após o encerramento antecipado do contrato',
} as const;

export function detectarForaVigencia(ctx: ContextoMovimento): ExcecaoDetectada | null {
  const { movimento, boletim, janela } = ctx;
  if (movimento.tpMovimento !== 'FATURA' || !boletim) return null;
  const avaliacao = avaliarVigencia(janela, boletim.dtExecucaoServico);
  if (avaliacao.vigente) return null;
  const descricao = DESCRICAO_MOTIVO[avaliacao.motivo];
  return {
    codigo: 'E2',
    gravidade: GRAVIDADE_POR_CODIGO.E2,
    idMovimento: movimento.id,
    sentido: null,
    valorCobrado: movimento.vlTotalMovimento,
    valorDevido: null,
    diferenca: null,
    memoria: {
      regra: 'Serviço executado fora da vigência do contrato',
      entradas: {
        motivo: avaliacao.motivo,
        dtExecucaoServico: iso(boletim.dtExecucaoServico),
        idBoletim: boletim.idBoletim,
      },
      passos: [
        `Data de execução do serviço: ${iso(boletim.dtExecucaoServico)}`,
        `Avaliação da vigência do contrato: ${descricao}`,
      ],
      resultado: `Serviço fora da vigência: ${descricao}`,
    },
  };
}

export function detectarResidualForaDoPrazo(ctx: ContextoMovimento): ExcecaoDetectada | null {
  const { movimento, boletim, corte, regras } = ctx;
  const prazoResidualDias = regras.prazoResidualDias;
  if (movimento.tpMovimento !== 'FATURA' || !boletim || !corte) return null;
  if (boletim.dtExecucaoServico.getTime() > corte.getTime()) return null;
  const limite = new Date(corte.getTime() + prazoResidualDias * DIA_MS);
  if (movimento.dtEmissaoNf.getTime() <= limite.getTime()) return null;
  return {
    codigo: 'E8',
    gravidade: GRAVIDADE_POR_CODIGO.E8,
    idMovimento: movimento.id,
    sentido: null,
    valorCobrado: movimento.vlTotalMovimento,
    valorDevido: null,
    diferenca: null,
    memoria: {
      regra: 'Faturamento residual emitido após o prazo contado do encerramento antecipado',
      entradas: {
        corte: iso(corte),
        prazoResidualDias: String(prazoResidualDias),
        limiteResidual: iso(limite),
        dtEmissaoNf: iso(movimento.dtEmissaoNf),
        dtExecucaoServico: iso(boletim.dtExecucaoServico),
      },
      passos: [
        `Data de corte do encerramento antecipado: ${iso(corte)}`,
        `Prazo residual: ${prazoResidualDias} dias corridos, limite em ${iso(limite)}`,
        `Data de emissão da nota fiscal: ${iso(movimento.dtEmissaoNf)}`,
      ],
      resultado: `Nota emitida em ${iso(movimento.dtEmissaoNf)}, após o limite residual de ${iso(limite)}`,
    },
  };
}
