import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { AuditService } from '../exceptions/audit.service';
import { DetectorRegistry } from '../exceptions/detector-registry';
import { IngestionService } from '../ingestion/ingestion.service';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { runSeed } from '../seed/seed';
import { SuggestionsService } from '../suggestions/suggestions.service';
import { ExtractionService } from './extraction.service';
import { MOCK_SOURCE } from './pattern-reader';

describe('extração de eventos e sugestões com o seed', () => {
  const prisma = new PrismaService();
  const auditService = new AuditService(prisma, new BalanceService(prisma), new DetectorRegistry());
  const suggestions = new SuggestionsService(prisma, auditService);
  const real = new ExtractionService(prisma, {
    mode: 'real',
    key: 'chave',
    model: 'gemini-teste',
    retryDelaysMs: [0, 0],
  });

  const clean = async (): Promise<void> => {
    await prisma.exceptionDecision.deleteMany();
    await prisma.pendingItem.deleteMany();
    await prisma.exception.deleteMany();
    await prisma.balanceEntry.deleteMany();
    await prisma.invoiceMovement.deleteMany();
    await prisma.contractBalance.deleteMany();
    await prisma.measurement.deleteMany();
    await prisma.lpuPrice.deleteMany();
    await prisma.suggestionDecision.deleteMany();
    await prisma.contractEvent.deleteMany();
    await prisma.documentExtraction.deleteMany();
    await prisma.clause.deleteMany();
    await prisma.gedDocument.deleteMany();
    await prisma.contract.deleteMany();
    await prisma.category.deleteMany();
    await prisma.sourceSapInvoice.deleteMany();
    await prisma.sourceFieldMeasurement.deleteMany();
    await prisma.sourceLpuItem.deleteMany();
    await prisma.sourceGedAttachment.deleteMany();
    await prisma.sourceContract.deleteMany();
  };

  const extraction = (attachmentId: string) => prisma.documentExtraction.findUniqueOrThrow({ where: { attachmentId } });
  const suggestionOf = (contractCode: string) =>
    prisma.contractEvent.findFirstOrThrow({
      where: { contractCode, source: 'AI' },
    });
  const geminiReplies = (events: unknown) =>
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ events }) }] } }],
        }),
      ),
    );
  const newAddendum = async (attachmentId: string, contractCode: string, text: string) => {
    await prisma.sourceGedAttachment.create({
      data: {
        attachmentId,
        contractCode,
        documentType: 'TERMO',
        fileName: `${attachmentId}.pdf`,
        uploadDate: '01/05/2026',
        extractedText: text,
      },
    });
    await new IngestionService(prisma).ingest();
  };

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await clean();
    await runSeed(prisma);
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('o seed extrai a suspensão do C-006 como sugestão, com a origem do mock', async () => {
    const s = await suggestionOf('C-006');
    expect(s).toMatchObject({
      type: 'SUSPENSION',
      status: 'SUGGESTED',
      extractionSource: MOCK_SOURCE,
      decidedBy: null,
    });
    expect(s.startDate?.toISOString().slice(0, 10)).toBe('2026-03-10');
    expect(s.endDate?.toISOString().slice(0, 10)).toBe('2026-03-20');
    expect(await extraction(s.attachmentId ?? '')).toMatchObject({
      status: 'EXTRACTED',
      suggestedCount: 1,
      attempts: 1,
    });
    expect(await suggestionOf('C-007')).toMatchObject({
      status: 'APPROVED',
      decidedBy: 'seed',
    });
  });

  it('texto sem informação útil fica extraído sem sugestões, e aditivo que já existe é descartado', async () => {
    expect(await extraction('GED-C-012-01')).toMatchObject({
      status: 'EXTRACTED',
      suggestedCount: 0,
      discards: {},
    });
    expect(await extraction('GED-C-012-CONTRATO')).toMatchObject({
      suggestedCount: 0,
      discards: { DUPLICATE: 1 },
    });
  });

  it('ingerir de novo não reextrai; texto alterado volta a pendente', async () => {
    const before = await extraction('GED-C-012-01');
    await new IngestionService(prisma).ingest();
    expect(await extraction('GED-C-012-01')).toEqual(before);
    await prisma.sourceGedAttachment.update({
      where: { attachmentId: 'GED-C-012-01' },
      data: { extractedText: 'O prazo fica prorrogado até 31/03/2027.' },
    });
    await new IngestionService(prisma).ingest();
    expect(await extraction('GED-C-012-01')).toMatchObject({
      status: 'PENDING',
      attempts: 0,
    });
    await new ExtractionService(prisma, {
      mode: 'mock',
      model: 'mock',
      retryDelaysMs: [],
    }).processPending();
    expect(await extraction('GED-C-012-01')).toMatchObject({
      status: 'EXTRACTED',
      suggestedCount: 1,
    });
  });

  it('Gemini fora do ar: 3 tentativas, falha listada por regional, tentar de novo', async () => {
    await newAddendum('GED-C-013-T1', 'C-013', 'Ficam suspensos os serviços de 01/05/2026 a 05/05/2026.');
    const spy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('fora', { status: 503 }));
    await real.processPending();
    expect(spy).toHaveBeenCalledTimes(3);
    expect(await extraction('GED-C-013-T1')).toMatchObject({
      status: 'FAILED',
      attempts: 3,
      error: 'HTTP_503',
    });
    expect((await real.failures('Sul')).map((f) => f.attachmentId)).toEqual(['GED-C-013-T1']);
    expect(await real.failures('Nordeste')).toEqual([]);
    await expect(real.retry('GED-C-013-T1', 'Nordeste')).rejects.toBeInstanceOf(NotFoundException);
    spy.mockImplementation(() => new Promise(() => undefined));
    await expect(real.retry('GED-C-013-T1', 'Sul')).resolves.toEqual({
      attachmentId: 'GED-C-013-T1',
      status: 'PENDING',
    });
    await expect(real.retry('GED-C-013-T1', 'Sul')).rejects.toBeInstanceOf(ConflictException);
  });

  it('Gemini real: trecho inventado e data fora do trecho são descartados, o resto entra', async () => {
    const excerpt = 'Ficam suspensos os serviços de 10/06/2026 a 12/06/2026.';
    await newAddendum('GED-C-001-T1', 'C-001', `Termo. ${excerpt}`);
    geminiReplies([
      {
        type: 'SUSPENSION',
        startDate: '2026-06-10',
        endDate: '2026-06-12',
        amount: null,
        excerpt,
      },
      {
        type: 'SUSPENSION',
        startDate: '2026-06-10',
        endDate: '2026-07-12',
        amount: null,
        excerpt,
      },
      {
        type: 'EXTENSION',
        startDate: null,
        endDate: '2027-01-31',
        amount: null,
        excerpt: 'Prorrogado até 31/01/2027.',
      },
    ]);
    await new ExtractionService(prisma, {
      mode: 'real',
      key: 'c',
      model: 'gemini-teste',
      retryDelaysMs: [],
    }).processPending();
    expect(await extraction('GED-C-001-T1')).toMatchObject({
      status: 'EXTRACTED',
      suggestedCount: 1,
      discards: { DATA_NOT_IN_EXCERPT: 1, EXCERPT_MISSING: 1 },
      model: 'gemini-teste',
    });
    expect(
      await prisma.contractEvent.count({
        where: { attachmentId: 'GED-C-001-T1' },
      }),
    ).toBe(1);
  });

  it('rejeitar exige motivo, não muda cálculo e não pode ser decidida de novo', async () => {
    const s = await prisma.contractEvent.findFirstOrThrow({
      where: { attachmentId: 'GED-C-001-T1' },
    });
    await expect(suggestions.decide(s.id, { action: 'REJECT' }, 'u1', 'Sul')).rejects.toThrow('rejeitar exige motivo');
    await expect(suggestions.decide(s.id, { action: 'APPROVE' }, 'u1', 'Nordeste')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const before = await prisma.exception.count({
      where: { contractCode: 'C-001' },
    });
    await expect(
      suggestions.decide(s.id, { action: 'REJECT', reason: 'WRONG_DATE', comment: ' errou ' }, 'u1', 'Sul'),
    ).resolves.toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'WRONG_DATE',
      decisionComment: 'errou',
      decidedBy: 'u1',
    });
    expect(await prisma.exception.count({ where: { contractCode: 'C-001' } })).toBe(before);
    await expect(suggestions.decide(s.id, { action: 'APPROVE' }, 'u1', 'Sul')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('aprovar a suspensão do C-006 refaz a auditoria e o E2 aparece; a lista some com ela', async () => {
    const s = await suggestionOf('C-006');
    expect((await suggestions.list('Nordeste')).map((x) => x.id)).toContain(s.id);
    expect(
      await prisma.exception.count({
        where: { contractCode: 'C-006', code: 'E2' },
      }),
    ).toBe(0);
    await expect(suggestions.decide(s.id, { action: 'APPROVE' }, 'u2', 'Nordeste')).resolves.toMatchObject({
      status: 'APPROVED',
    });
    expect(
      await prisma.exception.count({
        where: { contractCode: 'C-006', code: 'E2' },
      }),
    ).toBe(1);
    expect((await suggestions.list()).map((x) => x.id)).not.toContain(s.id);
  });

  it('duas aprovações ao mesmo tempo: uma vence e a outra recebe 409', async () => {
    const excerpt = 'O prazo fica prorrogado até 30/06/2027.';
    await newAddendum('GED-C-002-T1', 'C-002', excerpt);
    await new ExtractionService(prisma, {
      mode: 'mock',
      model: 'mock',
      retryDelaysMs: [],
    }).processPending();
    const s = await prisma.contractEvent.findFirstOrThrow({
      where: { attachmentId: 'GED-C-002-T1' },
    });
    const results = await Promise.allSettled([
      suggestions.decide(s.id, { action: 'APPROVE' }, 'a', 'Sul'),
      suggestions.decide(s.id, { action: 'APPROVE' }, 'b', 'Sul'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('erro 4xx não é repetido; reserva presa há mais de 5 min volta a pendente', async () => {
    await newAddendum('GED-C-005-T1', 'C-005', 'Ficam suspensos os serviços de 01/07/2026 a 03/07/2026.');
    const spy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('chave', { status: 403 }));
    const another = new ExtractionService(prisma, {
      mode: 'real',
      key: 'c',
      model: 'g',
      retryDelaysMs: [0, 0],
    });
    await another.processPending();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await extraction('GED-C-005-T1')).toMatchObject({
      status: 'FAILED',
      attempts: 1,
      error: 'HTTP_403',
    });
    await prisma.$executeRaw`UPDATE audit.document_extraction SET status = 'PROCESSING', updated_at = now() - interval '6 minutes' WHERE attachment_id = 'GED-C-005-T1'`;
    await prisma.$executeRaw`UPDATE audit.document_extraction SET status = 'PROCESSING' WHERE attachment_id = 'GED-C-013-T1'`;
    await another.releaseStuck();
    expect((await extraction('GED-C-005-T1')).status).toBe('PENDING');
    expect((await extraction('GED-C-013-T1')).status).toBe('PROCESSING');
    await prisma.documentExtraction.update({
      where: { attachmentId: 'GED-C-005-T1' },
      data: { status: 'EXTRACTED' },
    });
    await prisma.documentExtraction.update({
      where: { attachmentId: 'GED-C-013-T1' },
      data: { status: 'EXTRACTED' },
    });
  });

  it('texto alterado durante a extração: o resultado do texto antigo é descartado e o novo é extraído', async () => {
    await newAddendum('GED-C-009-T1', 'C-009', 'O prazo fica prorrogado até 31/12/2027.');
    const response = (endDate: string, excerpt: string) =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      events: [
                        {
                          type: 'EXTENSION',
                          startDate: null,
                          endDate,
                          amount: null,
                          excerpt,
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      );
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(async () => {
        await prisma.sourceGedAttachment.update({
          where: { attachmentId: 'GED-C-009-T1' },
          data: {
            extractedText: 'O prazo fica prorrogado até 31/01/2028.',
          },
        });
        await new IngestionService(prisma).ingest();
        return response('2027-12-31', 'O prazo fica prorrogado até 31/12/2027.');
      })
      .mockResolvedValueOnce(response('2028-01-31', 'O prazo fica prorrogado até 31/01/2028.'));
    await new ExtractionService(prisma, {
      mode: 'real',
      key: 'c',
      model: 'g',
      retryDelaysMs: [],
    }).processPending();
    const events = await prisma.contractEvent.findMany({
      where: { attachmentId: 'GED-C-009-T1' },
    });
    expect(events.map((e) => e.endDate?.toISOString().slice(0, 10))).toEqual(['2028-01-31']);
  });

  it('o banco recusa mudar uma decisão já tomada, mesmo fora da API', async () => {
    const rejected = await prisma.contractEvent.findFirstOrThrow({ where: { attachmentId: 'GED-C-001-T1' } });
    expect(rejected.status).toBe('REJECTED');
    await expect(
      prisma.contractEvent.update({ where: { id: rejected.id }, data: { status: 'APPROVED' } }),
    ).rejects.toThrow('decisão de evento contratual não pode ser alterada');
    await expect(
      prisma.contractEvent.update({ where: { id: rejected.id }, data: { decidedBy: 'outra pessoa' } }),
    ).rejects.toThrow('decisão de evento contratual não pode ser alterada');
    await expect(
      prisma.contractEvent.update({
        where: { id: rejected.id },
        data: { endDate: new Date('2026-07-12T00:00:00.000Z') },
      }),
    ).rejects.toThrow('decisão de evento contratual não pode ser alterada');
  });

  it('reabrir a suspensão aprovada do C-006 tira o E2, volta para a lista e guarda o histórico', async () => {
    const s = await suggestionOf('C-006');
    expect(s.status).toBe('APPROVED');
    await expect(suggestions.decide(s.id, { action: 'REOPEN', comment: 'curta' }, 'u3', 'Nordeste')).rejects.toThrow(
      'reabrir exige justificativa',
    );
    await expect(
      suggestions.decide(
        s.id,
        { action: 'REOPEN', reason: 'OTHER', comment: 'aprovei o termo errado' },
        'u3',
        'Nordeste',
      ),
    ).rejects.toThrow('motivo só é aceito ao rejeitar');
    await expect(
      suggestions.decide(s.id, { action: 'REOPEN', comment: '  aprovei o termo errado  ' }, 'u3', 'Nordeste'),
    ).resolves.toMatchObject({ status: 'SUGGESTED', decidedBy: null, decidedAt: null });
    expect(await prisma.exception.count({ where: { contractCode: 'C-006', code: 'E2', obsolete: false } })).toBe(0);
    expect((await suggestions.list('Nordeste')).map((x) => x.id)).toContain(s.id);
    expect((await suggestions.list('Nordeste', 'DECIDED')).map((x) => x.id)).not.toContain(s.id);
    await expect(
      suggestions.decide(s.id, { action: 'REOPEN', comment: 'de novo, sem decisão' }, 'u3', 'Nordeste'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(
      (await suggestions.history(s.id, 'Nordeste')).decisions.map((d) => [d.action, d.decider, d.comment]),
    ).toEqual([
      ['APPROVE', 'u2', null],
      ['REOPEN', 'u3', 'aprovei o termo errado'],
    ]);
    await expect(suggestions.history(s.id, 'Sul')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reabrir uma rejeitada não refaz a auditoria; o histórico do seed registra a aprovação antiga', async () => {
    const rejected = await prisma.contractEvent.findFirstOrThrow({ where: { attachmentId: 'GED-C-001-T1' } });
    const spy = jest.spyOn(auditService, 'audit');
    await suggestions.decide(rejected.id, { action: 'REOPEN', comment: 'o motivo estava errado' }, 'u1', 'Sul');
    expect(spy).not.toHaveBeenCalled();
    const c007 = await suggestionOf('C-007');
    expect(await suggestions.history(c007.id)).toMatchObject({
      id: c007.id,
      regionCode: 'Sudeste',
      status: 'APPROVED',
    });
    expect((await suggestions.history(c007.id)).decisions.map((d) => [d.action, d.decider])).toEqual([
      ['APPROVE', 'seed'],
    ]);
  });

  it('texto alterado torna obsoletas as sugestões pendentes do documento; a nova entra mesmo sendo igual', async () => {
    const mock = new ExtractionService(prisma, { mode: 'mock', model: 'mock', retryDelaysMs: [] });
    await newAddendum('GED-C-010-T1', 'C-010', 'Ficam suspensos os serviços de 10/08/2026 a 20/08/2026.');
    await mock.processPending();
    const oldOne = await prisma.contractEvent.findFirstOrThrow({ where: { attachmentId: 'GED-C-010-T1' } });
    await prisma.sourceGedAttachment.update({
      where: { attachmentId: 'GED-C-010-T1' },
      data: { extractedText: 'Ficam suspensos os serviços de 10/08/2026 a 20/08/2026. Sem faturamento.' },
    });
    await new IngestionService(prisma).ingest();
    expect((await prisma.contractEvent.findUniqueOrThrow({ where: { id: oldOne.id } })).status).toBe('OBSOLETE');
    expect((await suggestions.history(oldOne.id)).decisions.map((h) => [h.action, h.decider, h.comment])).toEqual([
      ['MARK_OBSOLETE', 'sistema', 'o texto do documento mudou'],
    ]);
    expect((await suggestions.list('Nordeste')).map((x) => x.id)).not.toContain(oldOne.id);
    await mock.processPending();
    const currentEvents = await prisma.contractEvent.findMany({
      where: { attachmentId: 'GED-C-010-T1', status: 'SUGGESTED' },
    });
    expect(currentEvents).toHaveLength(1);
    expect(currentEvents[0].id).not.toBe(oldOne.id);
  });

  it('sugestão obsoleta não pode ser aprovada nem reaberta', async () => {
    const obsolete = await prisma.contractEvent.findFirstOrThrow({
      where: { attachmentId: 'GED-C-010-T1', status: 'OBSOLETE' },
    });
    await expect(suggestions.decide(obsolete.id, { action: 'APPROVE' }, 'u3', 'Nordeste')).rejects.toThrow(
      'não é possível aprovar uma sugestão obsoleta',
    );
    await expect(
      suggestions.decide(obsolete.id, { action: 'REOPEN', comment: 'quero reabrir esta' }, 'u3', 'Nordeste'),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      prisma.contractEvent.update({
        where: { id: obsolete.id },
        data: { status: 'SUGGESTED' },
      }),
    ).rejects.toThrow('decisão de evento contratual não pode ser alterada');
  });

  it('observação jurídica: suspensão só nela vira sugestão; repetida no GED ou na prorrogação não duplica', async () => {
    const mock = new ExtractionService(prisma, { mode: 'mock', model: 'mock', retryDelaysMs: [] });
    expect(
      await prisma.contractEvent.count({ where: { contractCode: 'C-006', source: 'AI', type: 'SUSPENSION' } }),
    ).toBe(1);
    expect(await prisma.contractEvent.count({ where: { attachmentId: 'OBS-C-005' } })).toBe(0);
    await prisma.sourceContract.update({
      where: { contractCode: 'C-011' },
      data: { legalNotes: 'Ficam suspensos os serviços de 10/09/2026 a 20/09/2026.' },
    });
    await new IngestionService(prisma).ingest();
    await mock.processPending();
    const suggestion = await prisma.contractEvent.findFirstOrThrow({
      where: { attachmentId: 'OBS-C-011' },
      include: { document: true },
    });
    expect(suggestion).toMatchObject({ type: 'SUSPENSION', status: 'SUGGESTED' });
    expect(suggestion.document?.fileName).toBe('ds_obs_juridica');
    await prisma.sourceContract.update({
      where: { contractCode: 'C-011' },
      data: { legalNotes: 'Ficam suspensos os serviços de 10/09/2026 a 25/09/2026.' },
    });
    await new IngestionService(prisma).ingest();
    expect((await prisma.contractEvent.findUniqueOrThrow({ where: { id: suggestion.id } })).status).toBe('OBSOLETE');
    expect((await suggestions.history(suggestion.id)).decisions.map((h) => h.action)).toEqual(['MARK_OBSOLETE']);
    await mock.processPending();
    const before = await extraction('OBS-C-011');
    await new IngestionService(prisma).ingest();
    expect(await extraction('OBS-C-011')).toEqual(before);
    const created = await prisma.contractEvent.findFirstOrThrow({
      where: { attachmentId: 'OBS-C-011', status: 'SUGGESTED' },
    });
    await prisma.sourceContract.update({ where: { contractCode: 'C-011' }, data: { legalNotes: null } });
    await new IngestionService(prisma).ingest();
    expect((await prisma.contractEvent.findUniqueOrThrow({ where: { id: created.id } })).status).toBe('OBSOLETE');
    expect(await prisma.documentExtraction.findUnique({ where: { attachmentId: 'OBS-C-011' } })).toBeNull();
  });

  it('prorrogação da observação igual a dt_prorrogacao_fim é descartada como repetida', async () => {
    expect((await extraction('OBS-C-005')).discards).toMatchObject({ DUPLICATE: 1 });
    expect(await prisma.contractEvent.count({ where: { attachmentId: 'OBS-C-005' } })).toBe(0);
  });

  it('ingestão e decisão de sugestão no mesmo contrato ao mesmo tempo terminam sem deadlock', async () => {
    await newAddendum('GED-C-002-T2', 'C-002', 'O prazo fica prorrogado até 31/07/2027.');
    await new ExtractionService(prisma, { mode: 'mock', model: 'mock', retryDelaysMs: [] }).processPending();
    const s = await prisma.contractEvent.findFirstOrThrow({
      where: { attachmentId: 'GED-C-002-T2', status: 'SUGGESTED' },
    });
    const results = await Promise.allSettled([
      new IngestionService(prisma).ingest(),
      suggestions.decide(s.id, { action: 'APPROVE' }, 'u1'),
      new IngestionService(prisma).ingest(),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
    expect((await prisma.contractEvent.findUniqueOrThrow({ where: { id: s.id } })).status).toBe('APPROVED');
  });
});
