import { Injectable, NotFoundException } from '@nestjs/common';
import { dinheiro, excecaoPublica } from '../excecoes/excecao-publica';
import { PrismaService } from '../prisma/prisma.service';
import { precoVigente } from '../vigencia/preco';
import { dataCorte, fimEfetivo, suspensaoNaData } from '../vigencia/vigencia';
import { clausulaDoAlerta } from './clausula-do-alerta';

const MAIOR_ID = 2147483647;

const dia = (data: Date | null): string | null => (data ? data.toISOString().slice(0, 10) : null);

const motivoDa = (memoria: unknown): string | null => {
  const motivo = (memoria as { entradas?: { motivo?: unknown } } | null)?.entradas?.motivo;
  return typeof motivo === 'string' ? motivo : null;
};

@Injectable()
export class WorkspaceService {
  constructor(private readonly prisma: PrismaService) {}

  async montar(id: number, regional?: string) {
    if (!Number.isInteger(id) || id < 1 || id > MAIOR_ID) throw new NotFoundException('exceção não encontrada');
    const excecao = await this.prisma.excecao.findFirst({
      where: { id, ...(regional !== undefined && { contrato: { cdRegional: regional } }) },
      include: { contrato: true, movimento: { include: { medicao: true } } },
    });
    if (!excecao) throw new NotFoundException('exceção não encontrada');
    const { contrato } = excecao;
    const boletim = excecao.movimento.medicao;
    const competencia = boletim?.dtExecucaoServico ?? null;

    const [eventos, precos, clausulas] = await Promise.all([
      this.prisma.eventoContratual.findMany({
        where: { cdContrato: contrato.cdContrato },
        include: { documento: { select: { nmArquivo: true } } },
        orderBy: [{ id: 'asc' }],
      }),
      boletim
        ? this.prisma.precoLpu.findMany({
            where: { cdContrato: contrato.cdContrato, cdItemServico: boletim.cdItemServico },
            orderBy: [{ dtInicioVigencia: 'asc' }, { idSeq: 'asc' }],
          })
        : Promise.resolve([]),
      this.prisma.clausula.findMany({
        where: { cdContrato: contrato.cdContrato },
        include: { documento: { select: { nmArquivo: true } } },
        orderBy: { id: 'asc' },
      }),
    ]);

    const ordenados = [...eventos].sort((a, b) => {
      const ta = (a.dtInicio ?? a.dtFim)?.getTime() ?? Number.POSITIVE_INFINITY;
      const tb = (b.dtInicio ?? b.dtFim)?.getTime() ?? Number.POSITIVE_INFINITY;
      return ta - tb || a.id - b.id;
    });
    const janela = { dtInicio: contrato.dtInicio, dtFimOriginal: contrato.dtFimOriginal, eventos };
    const preco = boletim && competencia ? precoVigente(precos, boletim.cdItemServico, competencia) : null;

    const vigenteNaCompetencia = competencia && {
      fimEfetivo: dia(fimEfetivo(janela)),
      dataCorte: dia(dataCorte(eventos)),
      suspenso: suspensaoNaData(eventos, competencia),
      idEventosAplicados: eventos
        .filter(
          (e) =>
            e.status === 'APROVADO' &&
            (e.tipo !== 'SUSPENSAO' || suspensaoNaData([e], competencia)),
        )
        .map((e) => e.id),
      precoVigente: preco && { idSeq: preco.idSeq, vlUnitario: dinheiro(preco.vlUnitario) },
    };

    const { clausula, semClausula } = clausulaDoAlerta({
      codigo: excecao.codigo,
      motivo: motivoDa(excecao.memoriaCalculo),
      competencia,
      nrAditivoDoPreco: preco?.nrAditivoOrigem ?? null,
      clausulas: clausulas.map((c) => ({
        tipo: c.tipo,
        nrAditivo: c.nrAditivo,
        texto: c.texto,
        nmArquivo: c.documento.nmArquivo,
      })),
      eventos: eventos.map((e) => ({
        tipo: e.tipo,
        status: e.status,
        dtInicio: e.dtInicio,
        dtFim: e.dtFim,
        trechoLiteral: e.trechoLiteral,
        nmArquivo: e.documento?.nmArquivo ?? null,
      })),
    });

    return {
      excecao: excecaoPublica(excecao),
      competencia: dia(competencia),
      linhaDoTempo: {
        dtInicio: dia(contrato.dtInicio),
        dtFimOriginal: dia(contrato.dtFimOriginal),
        eventos: ordenados.map((e) => ({
          id: e.id,
          tipo: e.tipo,
          origem: e.origem,
          status: e.status,
          dtInicio: dia(e.dtInicio),
          dtFim: dia(e.dtFim),
          valor: dinheiro(e.valor),
          trechoLiteral: e.trechoLiteral,
        })),
        precos: precos.map((p) => ({
          idSeq: p.idSeq,
          vlUnitario: dinheiro(p.vlUnitario),
          dtInicioVigencia: dia(p.dtInicioVigencia),
          dtFimVigencia: dia(p.dtFimVigencia),
          nrAditivoOrigem: p.nrAditivoOrigem,
        })),
        vigenteNaCompetencia,
      },
      clausula,
      semClausula,
    };
  }
}
