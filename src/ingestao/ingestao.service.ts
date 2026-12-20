import { Injectable } from '@nestjs/common';
import { Prisma, TipoMovimento } from '@prisma/client';
import { parseDataOrigem } from '../dominio/data-origem';
import { marcarPendentes } from '../extracao/extracao.service';
import { PrismaService } from '../prisma/prisma.service';

const TIPOS_MOVIMENTO: string[] = Object.values(TipoMovimento);

const UM_DIA_MS = 24 * 60 * 60 * 1000;

const data = (texto: string, tabela: string, chave: string): Date => {
  try {
    return parseDataOrigem(texto);
  } catch (erro) {
    throw new Error(`${tabela} ${chave}: ${(erro as Error).message}`);
  }
};

const dataOpcional = (texto: string | null, tabela: string, chave: string): Date | null =>
  texto === null ? null : data(texto, tabela, chave);

const positivo = (valor: Prisma.Decimal | null): valor is Prisma.Decimal =>
  valor !== null && valor.greaterThan(0);

@Injectable()
export class IngestaoService {
  constructor(private readonly prisma: PrismaService) {}

  async ingerir(): Promise<void> {
    await this.prisma.$transaction((tx) => this.ingerirEm(tx), { timeout: 120000 });
  }

  private async ingerirEm(tx: Prisma.TransactionClient): Promise<void> {
    await this.contratos(tx);
    await this.documentos(tx);
    await marcarPendentes(tx);
    await this.precos(tx);
    await this.medicoes(tx);
    await this.movimentos(tx);
  }

  private async contratos(tx: Prisma.TransactionClient): Promise<void> {
    const origem = await tx.tbContratosMestre.findMany();
    for (const c of origem) {
      const chave = c.cdContrato;
      const tabela = 'tb_contratos_mestre';
      const dtInicio = data(c.dtInicioOrig, tabela, chave);
      const dtFimOriginal = data(c.dtFimOrig, tabela, chave);
      const dtProrrogacao = dataOpcional(c.dtProrrogacaoFim, tabela, chave);

      await tx.categoria.upsert({
        where: { cdCategoria: c.cdCategoria },
        create: { cdCategoria: c.cdCategoria, nmCategoria: c.cdCategoria },
        update: {},
      });
      const campos = {
        cdCategoria: c.cdCategoria,
        cdRegional: c.cdRegional,
        dtInicio,
        dtFimOriginal,
        vlTetoInicial: c.vlTetoInicial,
      };
      await tx.contrato.upsert({
        where: { cdContrato: chave },
        create: { cdContrato: chave, ...campos },
        update: campos,
      });

      await tx.eventoContratual.deleteMany({ where: { cdContrato: chave, origem: 'ESTRUTURADA' } });
      const base = { cdContrato: chave, origem: 'ESTRUTURADA', status: 'APROVADO' } as const;
      const eventos: Prisma.EventoContratualCreateManyInput[] = [];
      for (const valor of [c.vlAditivo1, c.vlAditivo2]) {
        if (positivo(valor)) eventos.push({ ...base, tipo: 'ADITIVO_FINANCEIRO', valor });
      }
      if (dtProrrogacao) eventos.push({ ...base, tipo: 'PRORROGACAO', dtFim: dtProrrogacao });
      await tx.eventoContratual.createMany({ data: eventos });
    }
  }

  private async documentos(tx: Prisma.TransactionClient): Promise<void> {
    for (const d of await tx.tbAnexosGed.findMany()) {
      if (d.idAnexo.startsWith('OBS-')) {
        throw new Error(`tb_anexos_ged ${d.idAnexo}: prefixo OBS- é reservado para ds_obs_juridica`);
      }
      const campos = {
        cdContrato: d.cdContrato,
        tpDocumento: d.tpDocumento,
        nmArquivo: d.nmArquivo,
        dtUpload: data(d.dtUpload, 'tb_anexos_ged', d.idAnexo),
        conteudoTexto: d.conteudoExtraidoTxt,
      };
      await tx.documentoGed.upsert({
        where: { idAnexo: d.idAnexo },
        create: { idAnexo: d.idAnexo, ...campos },
        update: campos,
      });
    }
    for (const c of await tx.tbContratosMestre.findMany()) {
      const idAnexo = `OBS-${c.cdContrato}`;
      const texto = c.dsObsJuridica?.trim() ? c.dsObsJuridica : null;
      if (texto === null) {
        await tx.documentoGed.updateMany({ where: { idAnexo }, data: { conteudoTexto: null } });
        continue;
      }
      const campos = {
        cdContrato: c.cdContrato,
        tpDocumento: 'OBS_JURIDICA',
        nmArquivo: 'ds_obs_juridica',
        dtUpload: data(c.dtInicioOrig, 'tb_contratos_mestre', c.cdContrato),
        conteudoTexto: texto,
      };
      await tx.documentoGed.upsert({ where: { idAnexo }, create: { idAnexo, ...campos }, update: campos });
    }
  }

  private async precos(tx: Prisma.TransactionClient): Promise<void> {
    const origem = await tx.tbItensLpuOrigem.findMany();
    const linhas = origem.map((p) => ({
      p,
      inicio: data(p.dtInicioVigencia, 'tb_itens_lpu_origem', String(p.idSeq)),
      fim: dataOpcional(p.dtFimVigencia, 'tb_itens_lpu_origem', String(p.idSeq)),
    }));
    for (const { p, inicio, fim } of linhas) {
      const proximo = linhas
        .filter((o) => o.p.cdContrato === p.cdContrato && o.p.cdItemServico === p.cdItemServico && o.inicio > inicio)
        .reduce<Date | null>((menor, o) => (menor === null || o.inicio < menor ? o.inicio : menor), null);
      const dtFimVigencia = fim ?? (proximo ? new Date(proximo.getTime() - UM_DIA_MS) : null);
      const campos = {
        cdContrato: p.cdContrato,
        cdItemServico: p.cdItemServico,
        vlUnitario: p.vlUnitario,
        dtInicioVigencia: inicio,
        dtFimVigencia,
        nrAditivoOrigem: p.nrAditivoOrigem,
      };
      await tx.precoLpu.upsert({
        where: { idSeq: p.idSeq },
        create: { idSeq: p.idSeq, ...campos },
        update: campos,
      });
    }
  }

  private async medicoes(tx: Prisma.TransactionClient): Promise<void> {
    for (const m of await tx.tbMedicoesCampo.findMany()) {
      const campos = {
        cdContrato: m.cdContrato,
        cdItemServico: m.cdItemServico,
        dtExecucaoServico: data(m.dtExecucaoServico, 'tb_medicoes_campo', m.idBoletim),
        dtAprovacaoCampo: data(m.dtAprovacaoCampo, 'tb_medicoes_campo', m.idBoletim),
        qtdMedida: m.qtdMedida,
        pctSlaAtingido: m.pctSlaAtingido,
      };
      await tx.medicao.upsert({
        where: { idBoletim: m.idBoletim },
        create: { idBoletim: m.idBoletim, ...campos },
        update: campos,
      });
    }
  }

  private async movimentos(tx: Prisma.TransactionClient): Promise<void> {
    const origem = await tx.tbFaturasSap.findMany({ orderBy: { id: 'asc' } });
    const contagem = new Map<string, number>();
    for (const f of origem) {
      const linha = (contagem.get(f.nrDocMiro) ?? 0) + 1;
      contagem.set(f.nrDocMiro, linha);
      if (!TIPOS_MOVIMENTO.includes(f.tpMovimento as TipoMovimento)) {
        throw new Error(`tb_faturas_sap ${f.nrDocMiro}/${linha}: tp_movimento desconhecido: ${f.tpMovimento}`);
      }
      const campos = {
        cdContrato: f.cdContrato,
        idBoletimRef: f.idBoletimRef,
        tpMovimento: f.tpMovimento as TipoMovimento,
        dtEmissaoNf: data(f.dtEmissaoNf, 'tb_faturas_sap', `${f.nrDocMiro}/${linha}`),
        qtdFaturada: f.qtdFaturada,
        vlUnitarioCobrado: f.vlUnitarioCobrado,
        vlTotalMovimento: f.vlTotalMovimento,
      };
      await tx.movimentoFatura.upsert({
        where: { nrDocMiro_linha: { nrDocMiro: f.nrDocMiro, linha } },
        create: { nrDocMiro: f.nrDocMiro, linha, ...campos },
        update: campos,
      });
    }
  }
}
