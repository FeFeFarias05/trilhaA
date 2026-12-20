import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { resolverRegras } from '../dominio/regras-categoria';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { dataCorte } from '../vigencia/vigencia';
import { precoVigente } from '../vigencia/preco';
import {
  detectarFaturaSemBoletim,
  detectarPrecoDivergente,
  detectarQuantidadeAcimaMedido,
  detectarSlaAbaixoMeta,
} from './detectores/item';
import { detectarEstornoInconsistente, detectarEstouroSaldo } from './detectores/saldo';
import { detectarForaVigencia, detectarResidualForaDoPrazo } from './detectores/vigencia';
import { ContextoMovimento, ExcecaoDetectada, Gravidade } from './tipos';
import { ListarExcecoesDto } from './dto/listar-excecoes.dto';

export interface ResultadoAuditoria {
  excecoes: ExcecaoDetectada[];
  pendencias: { idMovimento: number; motivo: 'SEM_PRECO_VIGENTE' }[];
}

const ORDEM_GRAVIDADE: Record<Gravidade, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 };

const chave = (idMovimento: number, codigo: string): string => `${idMovimento}:${codigo}`;

@Injectable()
export class AuditoriaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly saldo: SaldoService,
  ) {}

  async auditar(cdContrato: string): Promise<ResultadoAuditoria> {
    const contrato = await this.prisma.contrato.findUnique({
      where: { cdContrato },
      include: { categoria: true },
    });
    if (!contrato) {
      throw new NotFoundException(`Contrato ${cdContrato} não encontrado`);
    }
    const regras = resolverRegras(contrato.categoria);
    const [eventos, precos, medicoes, movimentos] = await Promise.all([
      this.prisma.eventoContratual.findMany({ where: { cdContrato, status: 'APROVADO' } }),
      this.prisma.precoLpu.findMany({ where: { cdContrato } }),
      this.prisma.medicao.findMany({ where: { cdContrato } }),
      this.prisma.movimentoFatura.findMany({ where: { cdContrato } }),
    ]);
    const { tetoTotal, lancamentos } = await this.saldo.consolidar(cdContrato);

    const janela = { dtInicio: contrato.dtInicio, dtFimOriginal: contrato.dtFimOriginal, eventos };
    const corte = dataCorte(eventos);
    const boletins = new Map(medicoes.map((m) => [m.idBoletim, m]));

    const excecoes: ExcecaoDetectada[] = [];
    const pendencias: ResultadoAuditoria['pendencias'] = [];
    for (const movimento of movimentos) {
      const boletim = (movimento.idBoletimRef && boletins.get(movimento.idBoletimRef)) || null;
      const preco = boletim
        ? (precoVigente(precos, boletim.cdItemServico, boletim.dtExecucaoServico)?.vlUnitario ?? null)
        : null;
      if (boletim && preco === null && movimento.tpMovimento === 'FATURA') {
        pendencias.push({ idMovimento: movimento.id, motivo: 'SEM_PRECO_VIGENTE' });
      }
      const ctx: ContextoMovimento = { movimento, boletim, precoVigente: preco, regras };
      const detectadas = [
        detectarPrecoDivergente(ctx),
        detectarSlaAbaixoMeta(ctx),
        detectarQuantidadeAcimaMedido(ctx),
        detectarFaturaSemBoletim(ctx),
        detectarForaVigencia({ movimento, boletim, janela }),
        detectarResidualForaDoPrazo({
          movimento,
          boletim,
          corte,
          prazoResidualDias: regras.prazoResidualDias,
        }),
      ];
      for (const d of detectadas) if (d) excecoes.push(d);
    }
    excecoes.push(
      ...detectarEstouroSaldo(tetoTotal, movimentos, lancamentos),
      ...detectarEstornoInconsistente(movimentos),
    );

    await this.persistir(cdContrato, excecoes);
    return { excecoes, pendencias };
  }

  private persistir(cdContrato: string, excecoes: ExcecaoDetectada[]): Promise<void> {
    const detectadas = new Map(excecoes.map((e) => [chave(e.idMovimento, e.codigo), e]));
    return this.prisma.$transaction(
      async (tx) => {
        const existentes = await tx.excecao.findMany({ where: { cdContrato } });
        const porChave = new Map(existentes.map((e) => [chave(e.idMovimento, e.codigo), e]));

        const obsoletas = existentes
          .filter((e) => e.status === 'ABERTA' && !detectadas.has(chave(e.idMovimento, e.codigo)))
          .map((e) => e.id);
        await tx.excecao.deleteMany({ where: { id: { in: obsoletas } } });

        for (const [k, d] of detectadas) {
          const campos = {
            gravidade: d.gravidade,
            sentido: d.sentido,
            valorCobrado: d.valorCobrado,
            valorDevido: d.valorDevido,
            diferenca: d.diferenca,
            memoriaCalculo: d.memoria as unknown as Prisma.InputJsonValue,
          };
          const atual = porChave.get(k);
          if (!atual) {
            await tx.excecao.create({
              data: { cdContrato, idMovimento: d.idMovimento, codigo: d.codigo, ...campos },
            });
          } else if (atual.status === 'ABERTA') {
            await tx.excecao.update({ where: { id: atual.id }, data: campos });
          }
        }
      },
      { timeout: 30000, maxWait: 10000 },
    );
  }

  async listar(filtros: ListarExcecoesDto) {
    const linhas = await this.prisma.excecao.findMany({
      where: {
        ...(filtros.cdContrato && { cdContrato: filtros.cdContrato }),
        ...(filtros.cdRegional && { contrato: { cdRegional: filtros.cdRegional } }),
      },
    });
    return linhas.sort(
      (a, b) =>
        ORDEM_GRAVIDADE[a.gravidade] - ORDEM_GRAVIDADE[b.gravidade] || a.idMovimento - b.idMovimento,
    );
  }
}
