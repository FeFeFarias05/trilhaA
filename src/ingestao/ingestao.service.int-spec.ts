import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IngestaoService } from './ingestao.service';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe('IngestaoService', () => {
  const prisma = new PrismaService();
  const servico = new IngestaoService(prisma);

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

  const contratoOrigem = (sobrescrita: Partial<Prisma.TbContratosMestreCreateInput> = {}) =>
    prisma.tbContratosMestre.create({
      data: {
        cdContrato: 'C1',
        cdCategoria: 'LIMPEZA',
        cdRegional: 'SUL',
        dtInicioOrig: '01/01/2024',
        dtFimOrig: '31/12/2024',
        vlTetoInicial: 100000,
        ...sobrescrita,
      },
    });

  beforeEach(limpar);
  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('gera contrato e eventos estruturados de aditivo e prorrogação', async () => {
    await contratoOrigem({
      vlAditivo1: 20000,
      vlAditivo2: 0,
      dtProrrogacaoFim: '30/06/2025',
    });

    await servico.ingerir();

    const contrato = await prisma.contrato.findUniqueOrThrow({ where: { cdContrato: 'C1' } });
    expect(contrato.dtInicio).toEqual(utc('2024-01-01'));
    expect(contrato.dtFimOriginal).toEqual(utc('2024-12-31'));
    const eventos = await prisma.eventoContratual.findMany({ orderBy: { tipo: 'asc' } });
    expect(eventos).toHaveLength(2);
    expect(eventos.map((e) => e.tipo)).toEqual(['ADITIVO_FINANCEIRO', 'PRORROGACAO']);
    expect(eventos.every((e) => e.origem === 'ESTRUTURADA' && e.status === 'APROVADO')).toBe(true);
    expect(eventos[0].valor?.toString()).toBe('20000');
    expect(eventos[1].dtFim).toEqual(utc('2025-06-30'));
  });

  it('cria categoria inexistente com padrões e não altera a existente', async () => {
    await prisma.categoria.create({
      data: { cdCategoria: 'VIGILANCIA', nmCategoria: 'Vigilância', slaMetaPct: 95 },
    });
    await contratoOrigem();
    await contratoOrigem({ cdContrato: 'C2', cdCategoria: 'VIGILANCIA' });

    await servico.ingerir();

    const nova = await prisma.categoria.findUniqueOrThrow({ where: { cdCategoria: 'LIMPEZA' } });
    expect(nova.slaMetaPct.toString()).toBe('98');
    expect(nova.regraDescontoSla).toBe('PROPORCIONAL');
    expect(nova.regraArredondamento).toBe('MEIO_PARA_CIMA');
    expect(nova.prazoResidualDias).toBe(90);
    const existente = await prisma.categoria.findUniqueOrThrow({ where: { cdCategoria: 'VIGILANCIA' } });
    expect(existente.slaMetaPct.toString()).toBe('95');
    expect(existente.nmCategoria).toBe('Vigilância');
  });

  it('fecha a vigência de preços abertos no dia anterior ao próximo início', async () => {
    await contratoOrigem();
    await prisma.tbItensLpuOrigem.createMany({
      data: [
        { idSeq: 1, cdContrato: 'C1', cdItemServico: 'I1', vlUnitario: 10, dtInicioVigencia: '01/01/2024' },
        { idSeq: 2, cdContrato: 'C1', cdItemServico: 'I1', vlUnitario: 12, dtInicioVigencia: '01/05/2024' },
        {
          idSeq: 3,
          cdContrato: 'C1',
          cdItemServico: 'I2',
          vlUnitario: 5,
          dtInicioVigencia: '01/01/2024',
          dtFimVigencia: '31/03/2024',
        },
        { idSeq: 4, cdContrato: 'C1', cdItemServico: 'I2', vlUnitario: 6, dtInicioVigencia: '01/06/2024' },
      ],
    });

    await servico.ingerir();

    const precos = await prisma.precoLpu.findMany({ orderBy: { idSeq: 'asc' } });
    expect(precos[0].dtFimVigencia).toEqual(utc('2024-04-30'));
    expect(precos[1].dtFimVigencia).toBeNull();
    expect(precos[2].dtFimVigencia).toEqual(utc('2024-03-31'));
    expect(precos[3].dtFimVigencia).toBeNull();
  });

  it('mantém estorno positivo com tipo ESTORNO e deriva a linha por documento', async () => {
    await contratoOrigem();
    await prisma.tbFaturasSap.createMany({
      data: [
        {
          nrDocMiro: 'M1',
          cdContrato: 'C1',
          tpMovimento: 'FATURA',
          dtEmissaoNf: '10/02/2024',
          qtdFaturada: 10,
          vlUnitarioCobrado: 10,
          vlTotalMovimento: 100,
        },
        {
          nrDocMiro: 'M1',
          cdContrato: 'C1',
          tpMovimento: 'ESTORNO',
          dtEmissaoNf: '11/02/2024',
          qtdFaturada: 2,
          vlUnitarioCobrado: 10,
          vlTotalMovimento: 20,
        },
      ],
    });

    await servico.ingerir();

    const movimentos = await prisma.movimentoFatura.findMany({ orderBy: { linha: 'asc' } });
    expect(movimentos.map((m) => [m.linha, m.tpMovimento])).toEqual([
      [1, 'FATURA'],
      [2, 'ESTORNO'],
    ]);
    expect(movimentos[1].vlTotalMovimento.toString()).toBe('20');
  });

  it('lança erro citando o cd_contrato quando a data é inválida', async () => {
    await contratoOrigem({ dtInicioOrig: '31/02/2024' });

    await expect(servico.ingerir()).rejects.toThrow(/tb_contratos_mestre.*C1/);
    expect(await prisma.contrato.count()).toBe(0);
  });

  it.each(['XYZ', 'toString'])('rejeita tp_movimento %s citando a linha da origem', async (tp) => {
    await contratoOrigem();
    await prisma.tbFaturasSap.create({
      data: {
        nrDocMiro: 'M9',
        cdContrato: 'C1',
        tpMovimento: tp,
        dtEmissaoNf: '10/02/2024',
        qtdFaturada: 1,
        vlUnitarioCobrado: 1,
        vlTotalMovimento: 1,
      },
    });
    await expect(servico.ingerir()).rejects.toThrow(`tb_faturas_sap M9/1: tp_movimento desconhecido: ${tp}`);
  });

  it('observação jurídica vira documento OBS- na fila; sem observação, nenhum', async () => {
    await contratoOrigem({ dsObsJuridica: 'Contrato suspenso de 10/03/2024 a 20/03/2024.' });
    await prisma.tbContratosMestre.create({
      data: {
        cdContrato: 'C2',
        cdCategoria: 'LIMPEZA',
        cdRegional: 'SUL',
        dtInicioOrig: '01/01/2024',
        dtFimOrig: '31/12/2024',
        vlTetoInicial: 1000,
      },
    });
    await servico.ingerir();
    const documentos = await prisma.documentoGed.findMany({ where: { tpDocumento: 'OBS_JURIDICA' } });
    expect(documentos.map((d) => [d.idAnexo, d.nmArquivo, d.conteudoTexto])).toEqual([
      ['OBS-C1', 'ds_obs_juridica', 'Contrato suspenso de 10/03/2024 a 20/03/2024.'],
    ]);
    expect((await prisma.extracaoDocumento.findUniqueOrThrow({ where: { idAnexo: 'OBS-C1' } })).status).toBe(
      'PENDENTE',
    );
    await prisma.tbContratosMestre.update({ where: { cdContrato: 'C1' }, data: { dsObsJuridica: null } });
    await servico.ingerir();
    expect((await prisma.documentoGed.findUniqueOrThrow({ where: { idAnexo: 'OBS-C1' } })).conteudoTexto).toBeNull();
  });

  it('anexo do GED com prefixo OBS- falha citando o id', async () => {
    await contratoOrigem();
    await prisma.tbAnexosGed.create({
      data: {
        idAnexo: 'OBS-C1',
        cdContrato: 'C1',
        tpDocumento: 'TERMO',
        nmArquivo: 'x.pdf',
        dtUpload: '01/01/2024',
        conteudoExtraidoTxt: 'texto',
      },
    });
    await expect(servico.ingerir()).rejects.toThrow('tb_anexos_ged OBS-C1');
  });

  it('é idempotente e preserva eventos de IA', async () => {
    await contratoOrigem({ vlAditivo1: 20000, dtProrrogacaoFim: '30/06/2025' });
    await prisma.tbItensLpuOrigem.create({
      data: { idSeq: 1, cdContrato: 'C1', cdItemServico: 'I1', vlUnitario: 10, dtInicioVigencia: '01/01/2024' },
    });
    await prisma.tbMedicoesCampo.create({
      data: {
        idBoletim: 'B1',
        cdContrato: 'C1',
        cdItemServico: 'I1',
        dtExecucaoServico: '05/02/2024',
        dtAprovacaoCampo: '06/02/2024',
        qtdMedida: 10,
        pctSlaAtingido: 99,
      },
    });
    await prisma.tbAnexosGed.create({
      data: {
        idAnexo: 'A1',
        cdContrato: 'C1',
        tpDocumento: 'ADITIVO',
        nmArquivo: 'a.pdf',
        dtUpload: '07/02/2024',
      },
    });
    await prisma.tbFaturasSap.create({
      data: {
        nrDocMiro: 'M1',
        cdContrato: 'C1',
        idBoletimRef: 'B1',
        tpMovimento: 'FATURA',
        dtEmissaoNf: '10/02/2024',
        qtdFaturada: 10,
        vlUnitarioCobrado: 10,
        vlTotalMovimento: 100,
      },
    });

    await servico.ingerir();
    await prisma.eventoContratual.create({
      data: { cdContrato: 'C1', tipo: 'SUSPENSAO', origem: 'IA', status: 'SUGERIDO' },
    });
    await servico.ingerir();

    expect(await prisma.contrato.count()).toBe(1);
    expect(await prisma.precoLpu.count()).toBe(1);
    expect(await prisma.medicao.count()).toBe(1);
    expect(await prisma.documentoGed.count()).toBe(1);
    expect(await prisma.movimentoFatura.count()).toBe(1);
    expect(await prisma.eventoContratual.count({ where: { origem: 'ESTRUTURADA' } })).toBe(2);
    expect(await prisma.eventoContratual.count({ where: { origem: 'IA' } })).toBe(1);
  });
});
