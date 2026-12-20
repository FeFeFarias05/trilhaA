import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { RegistroDetectores } from '../excecoes/registro-detectores';
import { IngestaoService } from '../ingestao/ingestao.service';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { executarSeed } from '../seed/seed';
import { SugestoesService } from '../sugestoes/sugestoes.service';
import { ExtracaoService } from './extracao.service';
import { ORIGEM_MOCK } from './leitor-de-padroes';

describe('extração de eventos e sugestões com o seed', () => {
  const prisma = new PrismaService();
  const auditoria = new AuditoriaService(prisma, new SaldoService(prisma), new RegistroDetectores());
  const sugestoes = new SugestoesService(prisma, auditoria);
  const real = new ExtracaoService(prisma, {
    modo: 'real',
    chave: 'chave',
    modelo: 'gemini-teste',
    esperasMs: [0, 0],
  });

  const limpar = async (): Promise<void> => {
    await prisma.decisaoExcecao.deleteMany();
    await prisma.pendencia.deleteMany();
    await prisma.excecao.deleteMany();
    await prisma.lancamentoSaldo.deleteMany();
    await prisma.movimentoFatura.deleteMany();
    await prisma.saldoContrato.deleteMany();
    await prisma.medicao.deleteMany();
    await prisma.precoLpu.deleteMany();
    await prisma.decisaoSugestao.deleteMany();
    await prisma.eventoContratual.deleteMany();
    await prisma.extracaoDocumento.deleteMany();
    await prisma.clausula.deleteMany();
    await prisma.documentoGed.deleteMany();
    await prisma.contrato.deleteMany();
    await prisma.categoria.deleteMany();
    await prisma.tbFaturasSap.deleteMany();
    await prisma.tbMedicoesCampo.deleteMany();
    await prisma.tbItensLpuOrigem.deleteMany();
    await prisma.tbAnexosGed.deleteMany();
    await prisma.tbContratosMestre.deleteMany();
  };

  const extracao = (idAnexo: string) => prisma.extracaoDocumento.findUniqueOrThrow({ where: { idAnexo } });
  const sugestaoDo = (cdContrato: string) =>
    prisma.eventoContratual.findFirstOrThrow({
      where: { cdContrato, origem: 'IA' },
    });
  const geminiResponde = (eventos: unknown) =>
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ eventos }) }] } }],
        }),
      ),
    );
  const novoTermo = async (idAnexo: string, cdContrato: string, texto: string) => {
    await prisma.tbAnexosGed.create({
      data: {
        idAnexo,
        cdContrato,
        tpDocumento: 'TERMO',
        nmArquivo: `${idAnexo}.pdf`,
        dtUpload: '01/05/2026',
        conteudoExtraidoTxt: texto,
      },
    });
    await new IngestaoService(prisma).ingerir();
  };

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await limpar();
    await executarSeed(prisma);
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('o seed extrai a suspensão do C-006 como sugestão, com a origem do mock', async () => {
    const s = await sugestaoDo('C-006');
    expect(s).toMatchObject({
      tipo: 'SUSPENSAO',
      status: 'SUGERIDO',
      origemExtracao: ORIGEM_MOCK,
      decididoPor: null,
    });
    expect(s.dtInicio?.toISOString().slice(0, 10)).toBe('2026-03-10');
    expect(s.dtFim?.toISOString().slice(0, 10)).toBe('2026-03-20');
    expect(await extracao(s.idAnexo ?? '')).toMatchObject({
      status: 'EXTRAIDO',
      sugeridos: 1,
      tentativas: 1,
    });
    expect(await sugestaoDo('C-007')).toMatchObject({
      status: 'APROVADO',
      decididoPor: 'seed',
    });
  });

  it('texto sem informação útil fica extraído sem sugestões, e aditivo que já existe é descartado', async () => {
    expect(await extracao('GED-C-012-01')).toMatchObject({
      status: 'EXTRAIDO',
      sugeridos: 0,
      descartes: {},
    });
    expect(await extracao('GED-C-012-CONTRATO')).toMatchObject({
      sugeridos: 0,
      descartes: { REPETIDO: 1 },
    });
  });

  it('ingerir de novo não reextrai; texto alterado volta a pendente', async () => {
    const antes = await extracao('GED-C-012-01');
    await new IngestaoService(prisma).ingerir();
    expect(await extracao('GED-C-012-01')).toEqual(antes);
    await prisma.tbAnexosGed.update({
      where: { idAnexo: 'GED-C-012-01' },
      data: { conteudoExtraidoTxt: 'O prazo fica prorrogado até 31/03/2027.' },
    });
    await new IngestaoService(prisma).ingerir();
    expect(await extracao('GED-C-012-01')).toMatchObject({
      status: 'PENDENTE',
      tentativas: 0,
    });
    await new ExtracaoService(prisma, {
      modo: 'mock',
      modelo: 'mock',
      esperasMs: [],
    }).processarPendentes();
    expect(await extracao('GED-C-012-01')).toMatchObject({
      status: 'EXTRAIDO',
      sugeridos: 1,
    });
  });

  it('Gemini fora do ar: 3 tentativas, falha listada por regional, tentar de novo', async () => {
    await novoTermo('GED-C-013-T1', 'C-013', 'Ficam suspensos os serviços de 01/05/2026 a 05/05/2026.');
    const espiao = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('fora', { status: 503 }));
    await real.processarPendentes();
    expect(espiao).toHaveBeenCalledTimes(3);
    expect(await extracao('GED-C-013-T1')).toMatchObject({
      status: 'FALHOU',
      tentativas: 3,
      erro: 'HTTP_503',
    });
    expect((await real.falhas('Sul')).map((f) => f.idAnexo)).toEqual(['GED-C-013-T1']);
    expect(await real.falhas('Nordeste')).toEqual([]);
    await expect(real.tentarDeNovo('GED-C-013-T1', 'Nordeste')).rejects.toBeInstanceOf(NotFoundException);
    espiao.mockImplementation(() => new Promise(() => undefined));
    await expect(real.tentarDeNovo('GED-C-013-T1', 'Sul')).resolves.toEqual({
      idAnexo: 'GED-C-013-T1',
      status: 'PENDENTE',
    });
    await expect(real.tentarDeNovo('GED-C-013-T1', 'Sul')).rejects.toBeInstanceOf(ConflictException);
  });

  it('Gemini real: trecho inventado e data fora do trecho são descartados, o resto entra', async () => {
    const trecho = 'Ficam suspensos os serviços de 10/06/2026 a 12/06/2026.';
    await novoTermo('GED-C-001-T1', 'C-001', `Termo. ${trecho}`);
    geminiResponde([
      {
        tipo: 'SUSPENSAO',
        dtInicio: '2026-06-10',
        dtFim: '2026-06-12',
        valor: null,
        trecho,
      },
      {
        tipo: 'SUSPENSAO',
        dtInicio: '2026-06-10',
        dtFim: '2026-07-12',
        valor: null,
        trecho,
      },
      {
        tipo: 'PRORROGACAO',
        dtInicio: null,
        dtFim: '2027-01-31',
        valor: null,
        trecho: 'Prorrogado até 31/01/2027.',
      },
    ]);
    await new ExtracaoService(prisma, {
      modo: 'real',
      chave: 'c',
      modelo: 'gemini-teste',
      esperasMs: [],
    }).processarPendentes();
    expect(await extracao('GED-C-001-T1')).toMatchObject({
      status: 'EXTRAIDO',
      sugeridos: 1,
      descartes: { DADO_FORA_DO_TRECHO: 1, TRECHO_AUSENTE: 1 },
      modelo: 'gemini-teste',
    });
    expect(
      await prisma.eventoContratual.count({
        where: { idAnexo: 'GED-C-001-T1' },
      }),
    ).toBe(1);
  });

  it('rejeitar exige motivo, não muda cálculo e não pode ser decidida de novo', async () => {
    const s = await prisma.eventoContratual.findFirstOrThrow({
      where: { idAnexo: 'GED-C-001-T1' },
    });
    await expect(sugestoes.decidir(s.id, { acao: 'REJEITAR' }, 'u1', 'Sul')).rejects.toThrow('rejeitar exige motivo');
    await expect(sugestoes.decidir(s.id, { acao: 'APROVAR' }, 'u1', 'Nordeste')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const antes = await prisma.excecao.count({
      where: { cdContrato: 'C-001' },
    });
    await expect(
      sugestoes.decidir(s.id, { acao: 'REJEITAR', motivo: 'DATA_ERRADA', comentario: ' errou ' }, 'u1', 'Sul'),
    ).resolves.toMatchObject({
      status: 'REJEITADO',
      motivoRejeicao: 'DATA_ERRADA',
      comentarioDecisao: 'errou',
      decididoPor: 'u1',
    });
    expect(await prisma.excecao.count({ where: { cdContrato: 'C-001' } })).toBe(antes);
    await expect(sugestoes.decidir(s.id, { acao: 'APROVAR' }, 'u1', 'Sul')).rejects.toBeInstanceOf(ConflictException);
  });

  it('aprovar a suspensão do C-006 refaz a auditoria e o E2 aparece; a lista some com ela', async () => {
    const s = await sugestaoDo('C-006');
    expect((await sugestoes.listar('Nordeste')).map((x) => x.id)).toContain(s.id);
    expect(
      await prisma.excecao.count({
        where: { cdContrato: 'C-006', codigo: 'E2' },
      }),
    ).toBe(0);
    await expect(sugestoes.decidir(s.id, { acao: 'APROVAR' }, 'u2', 'Nordeste')).resolves.toMatchObject({
      status: 'APROVADO',
    });
    expect(
      await prisma.excecao.count({
        where: { cdContrato: 'C-006', codigo: 'E2' },
      }),
    ).toBe(1);
    expect((await sugestoes.listar()).map((x) => x.id)).not.toContain(s.id);
  });

  it('duas aprovações ao mesmo tempo: uma vence e a outra recebe 409', async () => {
    const trecho = 'O prazo fica prorrogado até 30/06/2027.';
    await novoTermo('GED-C-002-T1', 'C-002', trecho);
    await new ExtracaoService(prisma, {
      modo: 'mock',
      modelo: 'mock',
      esperasMs: [],
    }).processarPendentes();
    const s = await prisma.eventoContratual.findFirstOrThrow({
      where: { idAnexo: 'GED-C-002-T1' },
    });
    const resultados = await Promise.allSettled([
      sugestoes.decidir(s.id, { acao: 'APROVAR' }, 'a', 'Sul'),
      sugestoes.decidir(s.id, { acao: 'APROVAR' }, 'b', 'Sul'),
    ]);
    expect(resultados.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('erro 4xx não é repetido; reserva presa há mais de 5 min volta a pendente', async () => {
    await novoTermo('GED-C-005-T1', 'C-005', 'Ficam suspensos os serviços de 01/07/2026 a 03/07/2026.');
    const espiao = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('chave', { status: 403 }));
    const outro = new ExtracaoService(prisma, {
      modo: 'real',
      chave: 'c',
      modelo: 'g',
      esperasMs: [0, 0],
    });
    await outro.processarPendentes();
    expect(espiao).toHaveBeenCalledTimes(1);
    expect(await extracao('GED-C-005-T1')).toMatchObject({
      status: 'FALHOU',
      tentativas: 1,
      erro: 'HTTP_403',
    });
    await prisma.$executeRaw`UPDATE auditoria.extracao_documento SET status = 'PROCESSANDO', atualizado_em = now() - interval '6 minutes' WHERE id_anexo = 'GED-C-005-T1'`;
    await prisma.$executeRaw`UPDATE auditoria.extracao_documento SET status = 'PROCESSANDO' WHERE id_anexo = 'GED-C-013-T1'`;
    await outro.liberarPresos();
    expect((await extracao('GED-C-005-T1')).status).toBe('PENDENTE');
    expect((await extracao('GED-C-013-T1')).status).toBe('PROCESSANDO');
    await prisma.extracaoDocumento.update({
      where: { idAnexo: 'GED-C-005-T1' },
      data: { status: 'EXTRAIDO' },
    });
    await prisma.extracaoDocumento.update({
      where: { idAnexo: 'GED-C-013-T1' },
      data: { status: 'EXTRAIDO' },
    });
  });

  it('texto alterado durante a extração: o resultado do texto antigo é descartado e o novo é extraído', async () => {
    await novoTermo('GED-C-009-T1', 'C-009', 'O prazo fica prorrogado até 31/12/2027.');
    const resposta = (dtFim: string, trecho: string) =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      eventos: [
                        {
                          tipo: 'PRORROGACAO',
                          dtInicio: null,
                          dtFim,
                          valor: null,
                          trecho,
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
        await prisma.tbAnexosGed.update({
          where: { idAnexo: 'GED-C-009-T1' },
          data: {
            conteudoExtraidoTxt: 'O prazo fica prorrogado até 31/01/2028.',
          },
        });
        await new IngestaoService(prisma).ingerir();
        return resposta('2027-12-31', 'O prazo fica prorrogado até 31/12/2027.');
      })
      .mockResolvedValueOnce(resposta('2028-01-31', 'O prazo fica prorrogado até 31/01/2028.'));
    await new ExtracaoService(prisma, {
      modo: 'real',
      chave: 'c',
      modelo: 'g',
      esperasMs: [],
    }).processarPendentes();
    const eventos = await prisma.eventoContratual.findMany({
      where: { idAnexo: 'GED-C-009-T1' },
    });
    expect(eventos.map((e) => e.dtFim?.toISOString().slice(0, 10))).toEqual(['2028-01-31']);
  });

  it('o banco recusa mudar uma decisão já tomada, mesmo fora da API', async () => {
    const rejeitada = await prisma.eventoContratual.findFirstOrThrow({ where: { idAnexo: 'GED-C-001-T1' } });
    expect(rejeitada.status).toBe('REJEITADO');
    await expect(
      prisma.eventoContratual.update({ where: { id: rejeitada.id }, data: { status: 'APROVADO' } }),
    ).rejects.toThrow('decisão de evento contratual não pode ser alterada');
    await expect(
      prisma.eventoContratual.update({ where: { id: rejeitada.id }, data: { decididoPor: 'outra pessoa' } }),
    ).rejects.toThrow('decisão de evento contratual não pode ser alterada');
    await expect(
      prisma.eventoContratual.update({
        where: { id: rejeitada.id },
        data: { dtFim: new Date('2026-07-12T00:00:00.000Z') },
      }),
    ).rejects.toThrow('decisão de evento contratual não pode ser alterada');
  });

  it('reabrir a suspensão aprovada do C-006 tira o E2, volta para a lista e guarda o histórico', async () => {
    const s = await sugestaoDo('C-006');
    expect(s.status).toBe('APROVADO');
    await expect(sugestoes.decidir(s.id, { acao: 'REABRIR', comentario: 'curta' }, 'u3', 'Nordeste')).rejects.toThrow(
      'reabrir exige justificativa',
    );
    await expect(
      sugestoes.decidir(
        s.id,
        { acao: 'REABRIR', motivo: 'OUTRO', comentario: 'aprovei o termo errado' },
        'u3',
        'Nordeste',
      ),
    ).rejects.toThrow('motivo só é aceito ao rejeitar');
    await expect(
      sugestoes.decidir(s.id, { acao: 'REABRIR', comentario: '  aprovei o termo errado  ' }, 'u3', 'Nordeste'),
    ).resolves.toMatchObject({ status: 'SUGERIDO', decididoPor: null, dtDecisao: null });
    expect(await prisma.excecao.count({ where: { cdContrato: 'C-006', codigo: 'E2', obsoleta: false } })).toBe(0);
    expect((await sugestoes.listar('Nordeste')).map((x) => x.id)).toContain(s.id);
    expect((await sugestoes.listar('Nordeste', 'DECIDIDA')).map((x) => x.id)).not.toContain(s.id);
    await expect(
      sugestoes.decidir(s.id, { acao: 'REABRIR', comentario: 'de novo, sem decisão' }, 'u3', 'Nordeste'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(
      (await sugestoes.historico(s.id, 'Nordeste')).decisoes.map((d) => [d.acao, d.decisor, d.comentario]),
    ).toEqual([
      ['APROVAR', 'u2', null],
      ['REABRIR', 'u3', 'aprovei o termo errado'],
    ]);
    await expect(sugestoes.historico(s.id, 'Sul')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reabrir uma rejeitada não refaz a auditoria; o histórico do seed registra a aprovação antiga', async () => {
    const rejeitada = await prisma.eventoContratual.findFirstOrThrow({ where: { idAnexo: 'GED-C-001-T1' } });
    const espiao = jest.spyOn(auditoria, 'auditar');
    await sugestoes.decidir(rejeitada.id, { acao: 'REABRIR', comentario: 'o motivo estava errado' }, 'u1', 'Sul');
    expect(espiao).not.toHaveBeenCalled();
    const c007 = await sugestaoDo('C-007');
    expect(await sugestoes.historico(c007.id)).toMatchObject({
      id: c007.id,
      cdRegional: 'Sudeste',
      status: 'APROVADO',
    });
    expect((await sugestoes.historico(c007.id)).decisoes.map((d) => [d.acao, d.decisor])).toEqual([
      ['APROVAR', 'seed'],
    ]);
  });

  it('texto alterado torna obsoletas as sugestões pendentes do documento; a nova entra mesmo sendo igual', async () => {
    const mock = new ExtracaoService(prisma, { modo: 'mock', modelo: 'mock', esperasMs: [] });
    await novoTermo('GED-C-010-T1', 'C-010', 'Ficam suspensos os serviços de 10/08/2026 a 20/08/2026.');
    await mock.processarPendentes();
    const antiga = await prisma.eventoContratual.findFirstOrThrow({ where: { idAnexo: 'GED-C-010-T1' } });
    await prisma.tbAnexosGed.update({
      where: { idAnexo: 'GED-C-010-T1' },
      data: { conteudoExtraidoTxt: 'Ficam suspensos os serviços de 10/08/2026 a 20/08/2026. Sem faturamento.' },
    });
    await new IngestaoService(prisma).ingerir();
    expect((await prisma.eventoContratual.findUniqueOrThrow({ where: { id: antiga.id } })).status).toBe('OBSOLETO');
    expect((await sugestoes.historico(antiga.id)).decisoes.map((h) => [h.acao, h.decisor, h.comentario])).toEqual([
      ['OBSOLETAR', 'sistema', 'o texto do documento mudou'],
    ]);
    expect((await sugestoes.listar('Nordeste')).map((x) => x.id)).not.toContain(antiga.id);
    await mock.processarPendentes();
    const atuais = await prisma.eventoContratual.findMany({ where: { idAnexo: 'GED-C-010-T1', status: 'SUGERIDO' } });
    expect(atuais).toHaveLength(1);
    expect(atuais[0].id).not.toBe(antiga.id);
  });

  it('sugestão obsoleta não pode ser aprovada nem reaberta', async () => {
    const obsoleta = await prisma.eventoContratual.findFirstOrThrow({
      where: { idAnexo: 'GED-C-010-T1', status: 'OBSOLETO' },
    });
    await expect(sugestoes.decidir(obsoleta.id, { acao: 'APROVAR' }, 'u3', 'Nordeste')).rejects.toThrow(
      'não é possível aprovar uma sugestão obsoleta',
    );
    await expect(
      sugestoes.decidir(obsoleta.id, { acao: 'REABRIR', comentario: 'quero reabrir esta' }, 'u3', 'Nordeste'),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      prisma.eventoContratual.update({
        where: { id: obsoleta.id },
        data: { status: 'SUGERIDO' },
      }),
    ).rejects.toThrow('decisão de evento contratual não pode ser alterada');
  });

  it('observação jurídica: suspensão só nela vira sugestão; repetida no GED ou na prorrogação não duplica', async () => {
    const mock = new ExtracaoService(prisma, { modo: 'mock', modelo: 'mock', esperasMs: [] });
    expect(
      await prisma.eventoContratual.count({ where: { cdContrato: 'C-006', origem: 'IA', tipo: 'SUSPENSAO' } }),
    ).toBe(1);
    expect(await prisma.eventoContratual.count({ where: { idAnexo: 'OBS-C-005' } })).toBe(0);
    await prisma.tbContratosMestre.update({
      where: { cdContrato: 'C-011' },
      data: { dsObsJuridica: 'Ficam suspensos os serviços de 10/09/2026 a 20/09/2026.' },
    });
    await new IngestaoService(prisma).ingerir();
    await mock.processarPendentes();
    const sugestao = await prisma.eventoContratual.findFirstOrThrow({
      where: { idAnexo: 'OBS-C-011' },
      include: { documento: true },
    });
    expect(sugestao).toMatchObject({ tipo: 'SUSPENSAO', status: 'SUGERIDO' });
    expect(sugestao.documento?.nmArquivo).toBe('ds_obs_juridica');
    await prisma.tbContratosMestre.update({
      where: { cdContrato: 'C-011' },
      data: { dsObsJuridica: 'Ficam suspensos os serviços de 10/09/2026 a 25/09/2026.' },
    });
    await new IngestaoService(prisma).ingerir();
    expect((await prisma.eventoContratual.findUniqueOrThrow({ where: { id: sugestao.id } })).status).toBe('OBSOLETO');
    expect((await sugestoes.historico(sugestao.id)).decisoes.map((h) => h.acao)).toEqual(['OBSOLETAR']);
    await mock.processarPendentes();
    const antes = await extracao('OBS-C-011');
    await new IngestaoService(prisma).ingerir();
    expect(await extracao('OBS-C-011')).toEqual(antes);
    const nova = await prisma.eventoContratual.findFirstOrThrow({
      where: { idAnexo: 'OBS-C-011', status: 'SUGERIDO' },
    });
    await prisma.tbContratosMestre.update({ where: { cdContrato: 'C-011' }, data: { dsObsJuridica: null } });
    await new IngestaoService(prisma).ingerir();
    expect((await prisma.eventoContratual.findUniqueOrThrow({ where: { id: nova.id } })).status).toBe('OBSOLETO');
    expect(await prisma.extracaoDocumento.findUnique({ where: { idAnexo: 'OBS-C-011' } })).toBeNull();
  });

  it('prorrogação da observação igual a dt_prorrogacao_fim é descartada como repetida', async () => {
    expect((await extracao('OBS-C-005')).descartes).toMatchObject({ REPETIDO: 1 });
    expect(await prisma.eventoContratual.count({ where: { idAnexo: 'OBS-C-005' } })).toBe(0);
  });
});
