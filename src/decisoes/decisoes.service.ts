import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { erroDeFormato, PedidoDecisao, proximoStatus } from './transicao';

const MAIOR_ID = 2147483647;
const TEMPO_MAXIMO_MS = 35000;

const naoEncontrada = () => new NotFoundException('exceção não encontrada');

const decisaoPublica = (d: {
  decisao: string;
  motivo: string | null;
  comentario: string | null;
  decisor: string;
  dtDecisao: Date;
}) => ({ acao: d.decisao, motivo: d.motivo, comentario: d.comentario, decisor: d.decisor, dtDecisao: d.dtDecisao });

@Injectable()
export class DecisoesService {
  constructor(private readonly prisma: PrismaService) {}

  async decidir(id: number, pedido: PedidoDecisao, decisor: string, regional?: string) {
    const erro = erroDeFormato(pedido);
    if (erro) throw new BadRequestException(erro);
    return this.prisma.$transaction(async (tx) => {
      const excecao = await this.encontrar(tx, id, regional);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${excecao.cdContrato}))`;
      const status = proximoStatus(pedido.acao, pedido.statusEsperado);
      if (status === null) throw new ConflictException('a ação não vale para o status atual');
      const { count } = await tx.excecao.updateMany({
        where: { id, status: pedido.statusEsperado },
        data: { status },
      });
      if (count === 0) {
        if (!(await tx.excecao.findUnique({ where: { id }, select: { id: true } }))) throw naoEncontrada();
        throw new ConflictException('a exceção mudou desde a última leitura');
      }
      const decisao = await tx.decisaoExcecao.create({
        data: {
          idExcecao: id,
          decisor,
          decisao: pedido.acao,
          motivo: pedido.motivo ?? null,
          comentario: pedido.comentario?.trim() || null,
        },
      });
      return { id, cdRegional: excecao.contrato.cdRegional, status, decisao: decisaoPublica(decisao) };
    }, { timeout: TEMPO_MAXIMO_MS, maxWait: 10000 });
  }

  async historico(id: number, regional?: string) {
    const excecao = await this.encontrar(this.prisma, id, regional);
    const decisoes = await this.prisma.decisaoExcecao.findMany({ where: { idExcecao: id }, orderBy: { id: 'asc' } });
    return {
      id,
      cdRegional: excecao.contrato.cdRegional,
      status: excecao.status,
      decisoes: decisoes.map(decisaoPublica),
    };
  }

  private async encontrar(tx: Prisma.TransactionClient, id: number, regional?: string) {
    if (!Number.isInteger(id) || id < 1 || id > MAIOR_ID) throw naoEncontrada();
    const excecao = await tx.excecao.findFirst({
      where: { id, ...(regional !== undefined && { contrato: { cdRegional: regional } }) },
      include: { contrato: { select: { cdRegional: true } } },
    });
    if (!excecao) throw naoEncontrada();
    return excecao;
  }
}
