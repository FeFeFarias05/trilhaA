import { extrairComGemini } from "./gemini";
import { FalhaExtracao } from "./sugestao";

const resposta = (eventos: unknown, status = 200) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(eventos) }] } }],
    }),
    {
      status,
    },
  );

describe("extrairComGemini", () => {
  afterEach(() => jest.restoreAllMocks());

  it("envia o texto entre delimitadores com a chave no header e lê os eventos", async () => {
    const espiao = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        resposta({
          eventos: [
            {
              tipo: "SUSPENSAO",
              dtInicio: "2026-03-10",
              dtFim: "2026-03-20",
              valor: null,
              trecho: "t",
            },
          ],
        }),
      );
    expect(
      await extrairComGemini(
        "chave",
        "gemini-3.5-flash-lite",
        "texto do termo",
      ),
    ).toEqual([
      {
        tipo: "SUSPENSAO",
        dtInicio: "2026-03-10",
        dtFim: "2026-03-20",
        valor: null,
        trecho: "t",
      },
    ]);
    const [url, init] = espiao.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect(url).not.toContain("chave");
    expect(new Headers(init.headers).get("x-goog-api-key")).toBe("chave");
    expect(init.body as string).toContain(
      "<<<DOCUMENTO\\ntexto do termo\\nDOCUMENTO>>>",
    );
  });

  it.each([
    ["HTTP_503", () => new Response("fora", { status: 503 })],
    ["RESPOSTA_VAZIA", () => new Response(JSON.stringify({ candidates: [] }))],
    [
      "RESPOSTA_INVALIDA",
      () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "não é json" }] } }],
          }),
        ),
    ],
    ["RESPOSTA_INVALIDA", () => resposta({ outra: 1 })],
  ])("falha com o código %s", async (codigo, criar) => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(criar());
    await expect(extrairComGemini("c", "m", "t")).rejects.toEqual(
      new FalhaExtracao(codigo),
    );
  });

  it("falha de rede e timeout viram códigos curtos", async () => {
    const espiao = jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new TypeError("fetch failed"));
    await expect(extrairComGemini("c", "m", "t")).rejects.toMatchObject({
      codigo: "REDE",
    });
    espiao.mockRejectedValue(
      Object.assign(new Error("x"), { name: "TimeoutError" }),
    );
    await expect(extrairComGemini("c", "m", "t")).rejects.toMatchObject({
      codigo: "TIMEOUT",
    });
  });
});
