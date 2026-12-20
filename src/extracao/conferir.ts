import { MotivoDescarte, Sugestao, TIPOS } from './sugestao';

export interface EventoExistente {
  tipo: string;
  status: string;
  dtInicio: Date | null;
  dtFim: Date | null;
  valor: { toFixed(casas: number): string } | null;
}

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const PALAVRA_DO_TIPO: Record<Sugestao['tipo'], RegExp> = {
  SUSPENSAO: /suspens/i,
  PRORROGACAO: /prorrog/i,
  ENCERRAMENTO_ANTECIPADO: /encerr|rescis/i,
  ADITIVO_FINANCEIRO: /acr[eé]sc/i,
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const VALOR = /^\d{1,15}(\.\d{1,2})?$/;

const espacos = (texto: string): string => texto.replace(/\s+/g, ' ').trim();

const dataValida = (v: string): boolean => {
  if (!ISO.test(v)) return false;
  const d = new Date(`${v}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

function formatoValido(s: Sugestao): boolean {
  const datas = [s.dtInicio, s.dtFim].filter((d): d is string => d !== null);
  if (!TIPOS.includes(s.tipo) || typeof s.trecho !== 'string' || !s.trecho.trim()) return false;
  if (datas.some((d) => !dataValida(d)) || (s.valor !== null && !VALOR.test(s.valor))) return false;
  if (s.tipo === 'SUSPENSAO') return s.dtInicio !== null && s.dtFim !== null;
  if (s.tipo === 'ADITIVO_FINANCEIRO') return s.valor !== null;
  return s.dtFim !== null;
}

function formasDaData(iso: string): string[] {
  const [ano, mes, dia] = iso.split('-');
  const d = Number(dia);
  const extenso = `${MESES[Number(mes) - 1]} de ${ano}`;
  return [
    `${dia}/${mes}/${ano}`,
    `${dia}.${mes}.${ano}`,
    `${d} de ${extenso}`,
    `${dia} de ${extenso}`,
    ...(d === 1 ? [`1º de ${extenso}`] : []),
  ];
}

function formasDoValor(valor: string): string[] {
  const [inteiro, centavos = '00'] = valor.split('.');
  const fracao = centavos.padEnd(2, '0');
  const milhar = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return [`${milhar},${fracao}`, `${inteiro},${fracao}`, ...(fracao === '00' ? [milhar, inteiro] : [])];
}

const escapar = (f: string): string => f.replace(/[.]/g, '\\.');

const contem = (trecho: string, formas: string[]): boolean =>
  formas.some((f) => new RegExp(`(^|[^\\d.,/])${escapar(f)}(?!\\d|[.,/]\\d)`, 'i').test(trecho));

const contemValor = (trecho: string, formas: string[]): boolean =>
  formas.some((f) => new RegExp(`R\\$\\s?${escapar(f)}(?!\\d|[.,]\\d)`).test(trecho));

const dia = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

const repete = (s: Sugestao, existentes: EventoExistente[]): boolean =>
  existentes.some(
    (e) =>
      e.status !== 'REJEITADO' &&
      e.status !== 'OBSOLETO' &&
      e.tipo === s.tipo &&
      dia(e.dtInicio) === s.dtInicio &&
      dia(e.dtFim) === s.dtFim &&
      (e.valor ? e.valor.toFixed(2) : null) === (s.valor === null ? null : Number(s.valor).toFixed(2)),
  );

export function conferir(
  sugestoes: Sugestao[],
  texto: string,
  existentes: EventoExistente[],
): { aceitas: Sugestao[]; descartes: Partial<Record<MotivoDescarte, number>> } {
  const textoNormal = espacos(texto);
  const aceitas: Sugestao[] = [];
  const descartes: Partial<Record<MotivoDescarte, number>> = {};
  const descartar = (motivo: MotivoDescarte) => {
    descartes[motivo] = (descartes[motivo] ?? 0) + 1;
  };
  for (const s of sugestoes) {
    if (!formatoValido(s)) descartar('FORMATO');
    else if (s.dtInicio && s.dtFim && s.dtInicio > s.dtFim) descartar('DATAS_INVALIDAS');
    else if (!textoNormal.includes(espacos(s.trecho))) descartar('TRECHO_AUSENTE');
    else if (!PALAVRA_DO_TIPO[s.tipo].test(s.trecho)) descartar('TIPO_FORA_DO_TRECHO');
    else if (
      [s.dtInicio, s.dtFim].some((d) => d !== null && !contem(s.trecho, formasDaData(d))) ||
      (s.valor !== null && !contemValor(s.trecho, formasDoValor(s.valor)))
    )
      descartar('DADO_FORA_DO_TRECHO');
    else if (repete(s, [...existentes, ...aceitas.map(paraExistente)])) descartar('REPETIDO');
    else aceitas.push({ ...s, trecho: espacos(s.trecho) });
  }
  return { aceitas, descartes };
}

const paraExistente = (s: Sugestao): EventoExistente => ({
  tipo: s.tipo,
  status: 'SUGERIDO',
  dtInicio: s.dtInicio ? new Date(`${s.dtInicio}T00:00:00.000Z`) : null,
  dtFim: s.dtFim ? new Date(`${s.dtFim}T00:00:00.000Z`) : null,
  valor: s.valor === null ? null : { toFixed: (c: number) => Number(s.valor).toFixed(c) },
});
