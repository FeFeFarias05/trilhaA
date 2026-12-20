import { TipoEvento } from "@prisma/client";
import { Sugestao } from "./sugestao";

export const ORIGEM_MOCK = "mock: leitor de padrões";

const DATA = "(\\d{2}/\\d{2}/\\d{4})";

const PADROES: {
  tipo: TipoEvento;
  regex: RegExp;
  montar: (m: RegExpExecArray) => Omit<Sugestao, "tipo" | "trecho">;
}[] = [
  {
    tipo: "SUSPENSAO",
    regex: new RegExp(`suspens\\w*[^.]{0,300}?\\bde ${DATA} a ${DATA}`, "i"),
    montar: (m) => ({ dtInicio: iso(m[1]), dtFim: iso(m[2]), valor: null }),
  },
  {
    tipo: "PRORROGACAO",
    regex: new RegExp(`prorrogad\\w*[^.]{0,300}?\\baté ${DATA}`, "i"),
    montar: (m) => ({ dtInicio: null, dtFim: iso(m[1]), valor: null }),
  },
  {
    tipo: "ENCERRAMENTO_ANTECIPADO",
    regex: new RegExp(`encerrad\\w* antecipadamente em ${DATA}`, "i"),
    montar: (m) => ({ dtInicio: null, dtFim: iso(m[1]), valor: null }),
  },
  {
    tipo: "ADITIVO_FINANCEIRO",
    regex: /acr[eé]sc\w*[^.]{0,300}?R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    montar: (m) => ({
      dtInicio: null,
      dtFim: null,
      valor: m[1].replace(/\./g, "").replace(",", "."),
    }),
  },
];

function iso(data: string): string {
  const [dia, mes, ano] = data.split("/");
  return `${ano}-${mes}-${dia}`;
}

const frases = (texto: string): string[] =>
  texto
    .split(/(?<=[.;])\s+(?=[A-ZÀ-Ú])/)
    .map((f) => f.trim())
    .filter(Boolean);

export function lerPadroes(texto: string): Sugestao[] {
  return frases(texto).flatMap((trecho) =>
    PADROES.flatMap(({ tipo, regex, montar }) => {
      const m = regex.exec(trecho);
      return m ? [{ tipo, ...montar(m), trecho }] : [];
    }),
  );
}
