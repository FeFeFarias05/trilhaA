import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { parseDataOrigem } from '../dominio/data-origem';
import { RegistroDetectores } from '../excecoes/registro-detectores';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { ExtracaoService } from '../extracao/extracao.service';
import { IngestaoService } from '../ingestao/ingestao.service';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { CATEGORIAS, CONTRATOS } from './dados';
import { aditivoDoPreco, clausulasDe, idDocumentoContrato, itemDe, textoDoContrato } from './clausulas';

const logger = new Logger('Seed');

async function inserirOrigem(prisma: PrismaService): Promise<void> {
  let idSeq = 0;
  await prisma.tbContratosMestre.createMany({
    data: CONTRATOS.map((c) => ({
      cdContrato: c.cdContrato,
      cdCategoria: c.cdCategoria,
      cdRegional: c.cdRegional,
      dtInicioOrig: c.inicio,
      dtFimOrig: c.fim,
      dtProrrogacaoFim: c.prorrogacao ?? null,
      vlTetoInicial: c.teto,
      vlAditivo1: c.aditivo1 ?? null,
      dsObsJuridica: c.obs,
    })),
    skipDuplicates: true,
  });
  await prisma.tbItensLpuOrigem.createMany({
    data: CONTRATOS.flatMap((c) =>
      c.precos.map((p, i) => ({
        idSeq: ++idSeq,
        nrAditivoOrigem: aditivoDoPreco(i),
        cdContrato: c.cdContrato,
        cdItemServico: itemDe(c.cdCategoria),
        vlUnitario: p.valor,
        dtInicioVigencia: p.inicio,
        dtFimVigencia: null,
      })),
    ),
    skipDuplicates: true,
  });
  await prisma.tbMedicoesCampo.createMany({
    data: CONTRATOS.flatMap((c) =>
      c.movimentos.flatMap((m) =>
        m.execucao
          ? [
              {
                idBoletim: `B-${m.doc}`,
                cdContrato: c.cdContrato,
                cdItemServico: itemDe(c.cdCategoria),
                dtExecucaoServico: m.execucao,
                dtAprovacaoCampo: m.execucao,
                qtdMedida: m.qtdMedida ?? m.qtd,
                pctSlaAtingido: m.sla ?? '100',
              },
            ]
          : [],
      ),
    ),
    skipDuplicates: true,
  });
  await prisma.tbAnexosGed.createMany({
    data: CONTRATOS.flatMap((c) =>
      c.anexo
        ? [
            {
              idAnexo: c.anexo.idAnexo,
              cdContrato: c.cdContrato,
              tpDocumento: c.anexo.tpDocumento,
              nmArquivo: c.anexo.nmArquivo,
              dtUpload: c.anexo.dtUpload,
              conteudoExtraidoTxt: c.anexo.texto,
            },
          ]
        : [],
    ),
    skipDuplicates: true,
  });
  if ((await prisma.tbFaturasSap.count()) === 0) {
    await prisma.tbFaturasSap.createMany({
      data: CONTRATOS.flatMap((c) =>
        c.movimentos.map((m) => ({
          nrDocMiro: m.doc,
          cdContrato: c.cdContrato,
          idBoletimRef: m.execucao ? `B-${m.doc}` : (m.boletimRef ?? null),
          tpMovimento: m.estorno ? 'ESTORNO' : 'FATURA',
          dtEmissaoNf: m.emissao,
          qtdFaturada: m.qtd,
          vlUnitarioCobrado: m.unitario,
          vlTotalMovimento: new Prisma.Decimal(m.qtd).mul(m.unitario),
        })),
      ),
    });
  }
}

async function semearClausulas(prisma: PrismaService): Promise<void> {
  if ((await prisma.clausula.count()) > 0) return;
  await prisma.tbAnexosGed.createMany({
    data: CONTRATOS.map((c) => ({
      idAnexo: idDocumentoContrato(c.cdContrato),
      cdContrato: c.cdContrato,
      tpDocumento: 'CONTRATO',
      nmArquivo: `${c.cdContrato.toLowerCase()}-contrato.pdf`,
      dtUpload: c.inicio,
      conteudoExtraidoTxt: textoDoContrato(c),
    })),
    skipDuplicates: true,
  });
  await new IngestaoService(prisma).ingerir();
  await prisma.clausula.createMany({
    data: CONTRATOS.flatMap((c) =>
      clausulasDe(c).map((k) => ({ ...k, cdContrato: c.cdContrato, idAnexo: idDocumentoContrato(c.cdContrato) })),
    ),
  });
}

async function extrairComMock(prisma: PrismaService): Promise<void> {
  await new ExtracaoService(prisma, { modo: 'mock', modelo: 'mock', esperasMs: [0, 0] }).processarPendentes();
}

async function aprovarDecisoesAntigas(prisma: PrismaService): Promise<void> {
  for (const c of CONTRATOS) {
    if (c.eventoIa?.status !== 'APROVADO') continue;
    const pendentes = await prisma.eventoContratual.findMany({
      where: { cdContrato: c.cdContrato, origem: 'IA', tipo: c.eventoIa.tipo, status: 'SUGERIDO' },
      select: { id: true },
    });
    for (const { id } of pendentes) {
      await prisma.$transaction([
        prisma.eventoContratual.update({
          where: { id },
          data: { status: 'APROVADO', decididoPor: 'seed', dtDecisao: new Date() },
        }),
        prisma.decisaoSugestao.create({ data: { idEvento: id, decisor: 'seed', decisao: 'APROVAR' } }),
      ]);
    }
  }
}

export async function executarSeed(prisma: PrismaService): Promise<void> {
  if ((await prisma.saldoContrato.count()) >= CONTRATOS.length) {
    await new IngestaoService(prisma).ingerir();
    await semearClausulas(prisma);
    logger.log('Origem já populada, seed ignorado');
    return;
  }
  for (const { cdCategoria, ...campos } of CATEGORIAS) {
    await prisma.categoria.upsert({
      where: { cdCategoria },
      create: { cdCategoria, ...campos },
      update: campos,
    });
  }
  await inserirOrigem(prisma);
  await new IngestaoService(prisma).ingerir();

  await semearClausulas(prisma);
  await extrairComMock(prisma);
  await aprovarDecisoesAntigas(prisma);
  const auditoria = new AuditoriaService(prisma, new SaldoService(prisma), new RegistroDetectores());
  for (const c of CONTRATOS) await auditoria.auditar(c.cdContrato);
  logger.log(`Seed concluído: ${CONTRATOS.length} contratos auditados`);
}
