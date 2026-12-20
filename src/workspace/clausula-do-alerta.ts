import { CodigoExcecao } from '@prisma/client';

export interface ClausulaFonte {
  tipo: 'PRAZO' | 'PRECO' | 'SLA' | 'TETO';
  nrAditivo: string | null;
  texto: string;
  nmArquivo: string;
}

export interface EventoFonte {
  tipo: 'ADITIVO_FINANCEIRO' | 'PRORROGACAO' | 'SUSPENSAO' | 'ENCERRAMENTO_ANTECIPADO';
  status: 'SUGERIDO' | 'APROVADO' | 'REJEITADO';
  dtInicio: Date | null;
  dtFim: Date | null;
  trechoLiteral: string | null;
  nmArquivo: string | null;
}

export interface ClausulaMostrada {
  tipo: string;
  texto: string;
  nmArquivo: string | null;
}

export type ResultadoClausula =
  | { clausula: ClausulaMostrada; semClausula: null }
  | { clausula: null; semClausula: string };

export const SEM_CLAUSULA_OPERACIONAL = 'regra operacional, sem cláusula contratual específica';
export const SEM_CLAUSULA_ENCONTRADA = 'cláusula não encontrada';

const achou = (c: ClausulaMostrada | undefined | null): ResultadoClausula =>
  c ? { clausula: c, semClausula: null } : { clausula: null, semClausula: SEM_CLAUSULA_ENCONTRADA };

const doContrato = (clausulas: ClausulaFonte[], tipo: ClausulaFonte['tipo'], nrAditivo: string | null = null) =>
  clausulas.find((c) => c.tipo === tipo && c.nrAditivo === nrAditivo);

function doEvento(
  eventos: EventoFonte[],
  tipo: EventoFonte['tipo'],
  cobre: (e: EventoFonte) => boolean = () => true,
): ClausulaMostrada | undefined {
  const evento = eventos.find((e) => e.tipo === tipo && e.status === 'APROVADO' && e.trechoLiteral && cobre(e));
  return evento?.trechoLiteral ? { tipo, texto: evento.trechoLiteral, nmArquivo: evento.nmArquivo } : undefined;
}

export function clausulaDoAlerta(entrada: {
  codigo: CodigoExcecao;
  motivo: string | null;
  competencia: Date | null;
  nrAditivoDoPreco: string | null;
  clausulas: ClausulaFonte[];
  eventos: EventoFonte[];
}): ResultadoClausula {
  const { codigo, motivo, competencia, clausulas, eventos } = entrada;
  switch (codigo) {
    case 'E1':
      return achou(doContrato(clausulas, 'PRECO', entrada.nrAditivoDoPreco));
    case 'E3':
      return achou(doContrato(clausulas, 'TETO'));
    case 'E4':
      return achou(doContrato(clausulas, 'SLA'));
    case 'E8':
      return achou(doEvento(eventos, 'ENCERRAMENTO_ANTECIPADO'));
    case 'E2':
      if (motivo === 'SUSPENSO' && competencia) {
        const t = competencia.getTime();
        return achou(
          doEvento(
            eventos,
            'SUSPENSAO',
            (e) => e.dtInicio !== null && e.dtFim !== null && e.dtInicio.getTime() <= t && t <= e.dtFim.getTime(),
          ),
        );
      }
      if (motivo === 'APOS_CORTE') return achou(doEvento(eventos, 'ENCERRAMENTO_ANTECIPADO'));
      return achou(doContrato(clausulas, 'PRAZO'));
    default:
      return { clausula: null, semClausula: SEM_CLAUSULA_OPERACIONAL };
  }
}
