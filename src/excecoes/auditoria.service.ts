import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { resolverRegras } from '../dominio/regras-categoria';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { dataCorte } from '../vigencia/vigencia';
import { precoVigente } from '../vigencia/preco';
import { executarDetectores } from './executar-detectores';
import { RegistroDetectores } from './registro-detectores';
import { ContextoMovimento, ExcecaoDetectada } from './tipos';
import { ListarExcecoesDto } from './dto/listar-excecoes.dto';

export interface ResultadoAuditoria {
  excecoes: ExcecaoDetectada[];
  pendencias: { idMovimento: number; motivo: 'SEM_PRECO_VIGENTE' }[];
}

const chave = (idMovimento: number, codigo: string): string => `${idMovimento}:${codigo}`;

@Injectable()
export class AuditoriaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly saldo: SaldoService,
    private readonly registro: RegistroDetectores,
  ) {}

  async auditar(cdContrato: string, regional?: string): Promise<ResultadoAuditoria> {
    const contrato = await this.prisma.contrato.findUnique({
      where: { cdContrato },
      include: { categoria: true },
    });
    if (!contrato || (regional !== undefined && contrato.cdRegional !== regional)) {
      throw new NotFoundException('contrato não encontrado');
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

    const contextos: ContextoMovimento[] = [];
    const pendencias: ResultadoAuditoria['pendencias'] = [];
    for (const movimento of movimentos) {
      const boletim = (movimento.idBoletimRef && boletins.get(movimento.idBoletimRef)) || null;
      const preco = boletim
        ? (precoVigente(precos, boletim.cdItemServico, boletim.dtExecucaoServico)?.vlUnitario ?? null)
        : null;
      if (boletim && preco === null && movimento.tpMovimento === 'FATURA') {
        pendencias.push({ idMovimento: movimento.id, motivo: 'SEM_PRECO_VIGENTE' });
      }
      contextos.push({ movimento, boletim, precoVigente: preco, regras, janela, corte });
    }
    const excecoes = executarDetectores(
      contextos,
      { tetoTotal, movimentos, lancamentos },
      this.registro.detectoresDe(contrato.cdCategoria),
    );

    await this.persistir(cdContrato, excecoes, pendencias);
    return { excecoes, pendencias };
  }

  private persistir(
    cdContrato: string,
    excecoes: ExcecaoDetectada[],
    pendencias: ResultadoAuditoria['pendencias'],
  ): Promise<void> {
    const detectadas = new Map(excecoes.map((e) => [chave(e.idMovimento, e.codigo), e]));
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cdContrato}))`;
        const existentes = await tx.excecao.findMany({ where: { cdContrato } });
        const porChave = new Map(existentes.map((e) => [chave(e.idMovimento, e.codigo), e]));

        const naoDetectadas = existentes
          .filter((e) => e.status === 'ABERTA' && !detectadas.has(chave(e.idMovimento, e.codigo)))
          .map((e) => e.id);
        await tx.excecao.deleteMany({
          where: { id: { in: naoDetectadas }, status: 'ABERTA', decisoes: { none: {} } },
        });
        await tx.excecao.updateMany({
          where: { id: { in: naoDetectadas }, status: 'ABERTA' },
          data: { obsoleta: true },
        });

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
            await tx.excecao.updateMany({
              where: { id: atual.id, status: 'ABERTA' },
              data: { ...campos, obsoleta: false },
            });
          } else if (atual.obsoleta) {
            await tx.excecao.update({ where: { id: atual.id }, data: { obsoleta: false } });
          }
        }

        const ids = pendencias.map((p) => p.idMovimento);
        await tx.pendencia.deleteMany({ where: { cdContrato, idMovimento: { notIn: ids } } });
        await tx.pendencia.createMany({
          data: pendencias.map((p) => ({ cdContrato, idMovimento: p.idMovimento, motivo: p.motivo })),
          skipDuplicates: true,
        });
      },
      { timeout: 30000, maxWait: 10000 },
    );
  }

  async listar(filtros: ListarExcecoesDto) {
    return this.prisma.excecao.findMany({
      where: {
        ...(filtros.cdContrato && { cdContrato: filtros.cdContrato }),
        ...(filtros.cdRegional && { contrato: { cdRegional: filtros.cdRegional } }),
      },
      include: { contrato: { select: { cdRegional: true } } },
      orderBy: [{ gravidade: 'asc' }, { idMovimento: 'asc' }, { codigo: 'asc' }],
      take: 500,
    });
  }

  listarPendencias(filtros: ListarExcecoesDto) {
    return this.prisma.pendencia.findMany({
      where: {
        ...(filtros.cdContrato && { cdContrato: filtros.cdContrato }),
        ...(filtros.cdRegional && { contrato: { cdRegional: filtros.cdRegional } }),
      },
      include: { movimento: true, contrato: { select: { cdRegional: true } } },
      orderBy: [{ cdContrato: 'asc' }, { idMovimento: 'asc' }],
      take: 500,
    });
  }
}
