import { conferir, EventoExistente } from "./conferir";
import { Sugestao } from "./sugestao";

const trecho =
  "Ficam suspensos os serviços de 10/03/2026 a 20/03/2026, sem faturamento.";
const texto = `Termo.\n${trecho.replace(" de 10", "\n de 10")} Fim.`;
const suspensao: Sugestao = {
  tipo: "SUSPENSAO",
  dtInicio: "2026-03-10",
  dtFim: "2026-03-20",
  valor: null,
  trecho,
};

describe("conferir", () => {
  it("aceita a sugestão sustentada pelo trecho, mesmo com quebras de linha no documento", () => {
    expect(conferir([suspensao], texto, [])).toEqual({
      aceitas: [suspensao],
      descartes: {},
    });
  });

  it.each([
    [
      "formato: tipo desconhecido",
      { ...suspensao, tipo: "MULTA" as never },
      "FORMATO",
    ],
    [
      "formato: suspensão sem início",
      { ...suspensao, dtInicio: null },
      "FORMATO",
    ],
    [
      "formato: data impossível",
      { ...suspensao, dtFim: "2026-02-30" },
      "FORMATO",
    ],
    [
      "datas fora de ordem",
      { ...suspensao, dtInicio: "2026-03-20", dtFim: "2026-03-10" },
      "DATAS_INVALIDAS",
    ],
    [
      "trecho inventado",
      { ...suspensao, trecho: "Fica suspenso de 10/03/2026 a 20/04/2026." },
      "TRECHO_AUSENTE",
    ],
    [
      "data fora do trecho",
      { ...suspensao, dtFim: "2026-04-20" },
      "DADO_FORA_DO_TRECHO",
    ],
  ])("descarta %s", (_nome, sugestao, motivo) => {
    expect(conferir([sugestao], texto, [])).toEqual({
      aceitas: [],
      descartes: { [motivo]: 1 },
    });
  });

  it("aceita data por extenso e valor com ou sem milhar", () => {
    const t = "Acréscimo de R$ 20.000,00 a partir de 1º de março de 2026.";
    const aditivo: Sugestao = {
      tipo: "ADITIVO_FINANCEIRO",
      dtInicio: "2026-03-01",
      dtFim: null,
      valor: "20000",
      trecho: t,
    };
    expect(conferir([aditivo], t, []).aceitas).toHaveLength(1);
    expect(
      conferir([{ ...aditivo, valor: "2000.00" }], t, []).descartes,
    ).toEqual({ DADO_FORA_DO_TRECHO: 1 });
  });

  it("descarta repetição de evento existente não rejeitado e repetição dentro da mesma resposta", () => {
    const existente: EventoExistente = {
      tipo: "SUSPENSAO",
      status: "APROVADO",
      dtInicio: new Date("2026-03-10T00:00:00.000Z"),
      dtFim: new Date("2026-03-20T00:00:00.000Z"),
      valor: null,
    };
    expect(conferir([suspensao], texto, [existente]).descartes).toEqual({
      REPETIDO: 1,
    });
    expect(
      conferir([suspensao], texto, [{ ...existente, status: "REJEITADO" }])
        .aceitas,
    ).toHaveLength(1);
    expect(conferir([suspensao, suspensao], texto, []).descartes).toEqual({
      REPETIDO: 1,
    });
  });

  it.each([
    ["número de data", "10", "Acréscimo a partir de 10/03/2026."],
    ["número do aditivo", "1", "Aditivo nº 1 com acréscimo de valor."],
    ["valor maior que começa igual", "20000", "Acréscimo de R$ 20.000.000,00."],
  ])("não confunde valor com %s", (_nome, valor, t) => {
    const aditivo: Sugestao = {
      tipo: "ADITIVO_FINANCEIRO",
      dtInicio: null,
      dtFim: null,
      valor,
      trecho: t,
    };
    expect(conferir([aditivo], t, []).descartes).toEqual({
      DADO_FORA_DO_TRECHO: 1,
    });
  });
});
