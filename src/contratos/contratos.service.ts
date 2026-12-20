import { Injectable, NotFoundException } from '@nestjs/common';
import { dinheiro } from '../excecoes/excecao-publica';
import { PADRAO_CODIGO } from '../excecoes/dto/listar-excecoes.dto';
import { PrismaService } from '../prisma/prisma.service';
import { dataCorte, fimEfetivo } from '../vigencia/vigencia';

export const LIMITES = { eventos: 200, precos: 500, clausulas: 50, excecoes: 100 } as const;

const dia = (data: Date | null): string | null => (data ? data.toISOString().slice(0, 10) : null);

const naoEncontrado = () => new NotFoundException('contrato não encontrado');

@Injectable()
export class ContratosService {
  constructor(private readonly prisma: PrismaService) {}

  async contexto(cdContrato: string, regional?: string) {
    if (!PADRAO_CODIGO.test(cdContrato)) throw naoEncontrado();
    const contrato = await this.prisma.contrato.findFirst({
      where: { cdContrato, ...(regional !== undefined && { cdRegional: regional }) },
      include: { saldo: true },
    });
    if (!contrato) throw naoEncontrado();

    const [vigencia, eventos, precos, clausulas, excecoes] = await Promise.all([
      this.prisma.eventoContratual.findMany({
        where: { cdContrato, status: 'APROVADO', tipo: { in: ['PRORROGACAO', 'ENCERRAMENTO_ANTECIPADO'] } },
        select: { tipo: true, status: true, dtInicio: true, dtFim: true },
      }),
      this.prisma.eventoContratual.findMany({
        where: { cdContrato, status: 'APROVADO' },
        orderBy: [{ dtInicio: 'asc' }, { dtFim: 'asc' }, { id: 'asc' }],
        take: LIMITES.eventos + 1,
      }),
      this.prisma.precoLpu.findMany({
        where: { cdContrato },
        orderBy: [{ cdItemServico: 'asc' }, { dtInicioVigencia: 'asc' }, { idSeq: 'asc' }],
        take: LIMITES.precos + 1,
      }),
      this.prisma.clausula.findMany({ where: { cdContrato }, orderBy: { id: 'asc' }, take: LIMITES.clausulas + 1 }),
      this.prisma.excecao.findMany({
        where: { cdContrato, status: 'ABERTA' },
        include: { movimento: { include: { medicao: true } } },
        orderBy: { id: 'asc' },
        take: LIMITES.excecoes + 1,
      }),
    ]);

    const truncado = (
      [
        ['eventos', eventos],
        ['precos', precos],
        ['clausulas', clausulas],
        ['excecoes', excecoes],
      ] as const
    )
      .filter(([nome, lista]) => lista.length > LIMITES[nome])
      .map(([nome]) => nome);
    const { saldo } = contrato;

    return {
      contrato: {
        cdContrato: contrato.cdContrato,
        cdCategoria: contrato.cdCategoria,
        cdRegional: contrato.cdRegional,
        dtInicio: dia(contrato.dtInicio),
        dtFimOriginal: dia(contrato.dtFimOriginal),
        dtFimEfetivo: dia(
          dataCorte(vigencia) ?? fimEfetivo({ dtFimOriginal: contrato.dtFimOriginal, eventos: vigencia }),
        ),
        vlTetoInicial: dinheiro(contrato.vlTetoInicial),
        saldo: saldo && {
          tetoTotal: dinheiro(saldo.tetoTotal),
          consumido: dinheiro(saldo.consumido),
          disponivel: dinheiro(saldo.tetoTotal.minus(saldo.consumido)),
        },
      },
      eventos: eventos.slice(0, LIMITES.eventos).map((e) => ({
        tipo: e.tipo,
        origem: e.origem,
        dtInicio: dia(e.dtInicio),
        dtFim: dia(e.dtFim),
        valor: dinheiro(e.valor),
        trechoLiteral: e.trechoLiteral,
      })),
      precos: precos.slice(0, LIMITES.precos).map((p) => ({
        cdItemServico: p.cdItemServico,
        vlUnitario: dinheiro(p.vlUnitario),
        dtInicioVigencia: dia(p.dtInicioVigencia),
        dtFimVigencia: dia(p.dtFimVigencia),
        nrAditivoOrigem: p.nrAditivoOrigem,
      })),
      clausulas: clausulas.slice(0, LIMITES.clausulas).map((c) => ({
        tipo: c.tipo,
        nrAditivo: c.nrAditivo,
        texto: c.texto,
      })),
      excecoes: excecoes.slice(0, LIMITES.excecoes).map((e) => ({
        codigo: e.codigo,
        competencia: dia(e.movimento.medicao?.dtExecucaoServico ?? null),
        valorCobrado: dinheiro(e.valorCobrado),
        valorDevido: dinheiro(e.valorDevido),
        diferenca: dinheiro(e.diferenca),
        sentido: e.sentido,
      })),
      truncado,
    };
  }
}
