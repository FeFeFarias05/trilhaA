import { lerPadroes } from "./leitor-de-padroes";

describe("lerPadroes (mock)", () => {
  it("lê a suspensão do termo do C-006 com o trecho literal", () => {
    const trecho =
      "Ficam suspensos os serviços de vigilância de 10/03/2026 a 20/03/2026, sem execução nem faturamento no período.";
    expect(lerPadroes(`Termo aditivo. ${trecho} Fim.`)).toEqual([
      {
        tipo: "SUSPENSAO",
        dtInicio: "2026-03-10",
        dtFim: "2026-03-20",
        valor: null,
        trecho,
      },
    ]);
  });

  it("lê encerramento, prorrogação e aditivo de valor", () => {
    const texto =
      "O contrato fica encerrado antecipadamente em 30/06/2026, admitido o faturamento residual. " +
      "O prazo fica prorrogado até 31/03/2027. " +
      "O valor máximo é de R$ 120.000,00, acrescido de R$ 20.000,00 pelo aditivo financeiro nº 1.";
    expect(
      lerPadroes(texto).map(({ tipo, dtFim, valor }) => [tipo, dtFim, valor]),
    ).toEqual([
      ["ENCERRAMENTO_ANTECIPADO", "2026-06-30", null],
      ["PRORROGACAO", "2027-03-31", null],
      ["ADITIVO_FINANCEIRO", null, "20000.00"],
    ]);
  });

  it("texto sem informação útil devolve nada", () => {
    expect(
      lerPadroes(
        "Cláusula de foro. As partes elegem o foro da comarca da sede da contratante.",
      ),
    ).toEqual([]);
  });
});
