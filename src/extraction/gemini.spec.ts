import { extractWithGemini } from './gemini';
import { ExtractionFailure } from './suggestion';

const response = (events: unknown, status = 200) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(events) }] } }],
    }),
    {
      status,
    },
  );

describe('extractWithGemini', () => {
  afterEach(() => jest.restoreAllMocks());

  it('envia o texto entre delimitadores com a chave no header e lê os eventos', async () => {
    const spy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      response({
        events: [
          {
            type: 'SUSPENSION',
            startDate: '2026-03-10',
            endDate: '2026-03-20',
            amount: null,
            excerpt: 't',
          },
        ],
      }),
    );
    expect(await extractWithGemini('chave', 'gemini-3.5-flash-lite', 'texto do termo')).toEqual([
      {
        type: 'SUSPENSION',
        startDate: '2026-03-10',
        endDate: '2026-03-20',
        amount: null,
        excerpt: 't',
      },
    ]);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect(url).not.toContain('chave');
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe('chave');
    expect(init.body as string).toContain('<<<DOCUMENTO\\ntexto do termo\\nDOCUMENTO>>>');
  });

  it.each([
    ['HTTP_503', () => new Response('fora', { status: 503 })],
    ['EMPTY_RESPONSE', () => new Response(JSON.stringify({ candidates: [] }))],
    [
      'INVALID_RESPONSE',
      () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: 'não é json' }] } }],
          }),
        ),
    ],
    ['INVALID_RESPONSE', () => response({ other: 1 })],
  ])('falha com o código %s', async (code, build) => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(build());
    await expect(extractWithGemini('c', 'm', 't')).rejects.toEqual(new ExtractionFailure(code));
  });

  it('falha de rede e timeout viram códigos curtos', async () => {
    const spy = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    await expect(extractWithGemini('c', 'm', 't')).rejects.toMatchObject({
      code: 'NETWORK',
    });
    spy.mockRejectedValue(Object.assign(new Error('x'), { name: 'TimeoutError' }));
    await expect(extractWithGemini('c', 'm', 't')).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
  });
});
