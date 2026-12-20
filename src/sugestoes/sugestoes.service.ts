import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EventoContratual, StatusEvento } from '@prisma/client';
import { COMENTARIO_MAX, COMENTARIO_MIN } from '../decisoes/transicao';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { dinheiro } from '../excecoes/excecao-publica';
import { PrismaService } from '../prisma/prisma.service';
import { DecidirSugestaoDto } from './decidir-sugestao.dto';

const MAIOR_ID = 2147483647;

const DESTINO: Record<DecidirSugestaoDto['acao'], { de: StatusEvento[]; para: StatusEvento }> = {
  APROVAR: { de: ['SUGERIDO'], para: 'APROVADO' },
  REJEITAR: { de: ['SUGERIDO'], para: 'REJEITADO' },
  REABRIR: { de: ['APROVADO', 'REJEITADO'], para: 'SUGERIDO' },
};

const NOME_DO_STATUS: Record<StatusEvento, string> = {
  SUGERIDO: 'pendente',
  APROVADO: 'aprovada',
  REJEITADO: 'rejeitada',
  OBSOLETO: 'obsoleta',
};

const dia = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

const naoEncontrada = () => new NotFoundException('sugestão não encontrada');

const sugestaoPublica = (
  e: EventoContratual & { contrato: { cdRegional: string }; documento: { nmArquivo: string } | null },
) => ({
  id: e.id,
  cdContrato: e.cdContrato,
  cdRegional: e.contrato.cdRegional,
  tipo: e.tipo,
  dtInicio: dia(e.dtInicio),
  dtFim: dia(e.dtFim),
  valor: dinheiro(e.valor),
  trechoLiteral: e.trechoLiteral,
  nmArquivo: e.documento?.nmArquivo ?? null,
  origemExtracao: e.origemExtracao,
  status: e.status,
  decididoPor: e.decididoPor,
  dtDecisao: e.dtDecisao,
  motivoRejeicao: e.motivoRejeicao,
  comentarioDecisao: e.comentarioDecisao,
});

const incluir = { contrato: { select: { cdRegional: true } }, documento: { select: { nmArquivo: true } } } as const;

export function erroDoPedido({ acao, motivo, comentario }: DecidirSugestaoDto): string | null {
  const tamanho = comentario?.trim().length ?? 0;
  if (acao === 'REJEITAR' && !motivo) return 'rejeitar exige motivo';
  if (acao !== 'REJEITAR' && motivo) return 'motivo só é aceito ao rejeitar';
  if (acao === 'REABRIR' && (tamanho < COMENTARIO_MIN || tamanho > COMENTARIO_MAX)) {
    return `reabrir exige justificativa de ${COMENTARIO_MIN} a ${COMENTARIO_MAX} caracteres`;
  }
  return null;
}

@Injectable()
export class SugestoesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(regional?: string, situacao: 'PENDENTE' | 'DECIDIDA' = 'PENDENTE') {
    const linhas = await this.prisma.eventoContratual.findMany({
      where: {
        origem: 'IA',
        status: situacao === 'PENDENTE' ? 'SUGERIDO' : { in: ['APROVADO', 'REJEITADO'] },
        ...(regional !== undefined && { contrato: { cdRegional: regional } }),
      },
      include: incluir,
      orderBy: { id: 'asc' },
    });
    return linhas.map(sugestaoPublica);
  }

  async historico(id: number, regional?: string) {
    await this.localizar(id, regional);
    const sugestao = await this.prisma.eventoContratual.findUniqueOrThrow({
      where: { id },
      select: { status: true, contrato: { select: { cdRegional: true } } },
    });
    const decisoes = await this.prisma.decisaoSugestao.findMany({ where: { idEvento: id }, orderBy: { id: 'asc' } });
    return {
      id,
      cdRegional: sugestao.contrato.cdRegional,
      status: sugestao.status,
      decisoes: decisoes.map(({ decisao, motivo, comentario, decisor, dtDecisao }) => ({
        acao: decisao,
        motivo,
        comentario,
        decisor,
        dtDecisao,
      })),
    };
  }

  async decidir(id: number, pedido: DecidirSugestaoDto, decisor: string, regional?: string) {
    const erro = erroDoPedido(pedido);
    if (erro) throw new BadRequestException(erro);
    const { cdContrato } = await this.localizar(id, regional);
    const comentario = pedido.comentario?.trim() || null;
    const { anterior, decidida } = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cdContrato}))`;
      const { status: atual } = await tx.eventoContratual.findUniqueOrThrow({
        where: { id },
        select: { status: true },
      });
      const regra = DESTINO[pedido.acao];
      if (!regra.de.includes(atual))
        throw new ConflictException(
          `não é possível ${pedido.acao.toLowerCase()} uma sugestão ${NOME_DO_STATUS[atual]}`,
        );
      const reabrindo = pedido.acao === 'REABRIR';
      const { count } = await tx.eventoContratual.updateMany({
        where: { id, status: atual },
        data: {
          status: regra.para,
          decididoPor: reabrindo ? null : decisor,
          dtDecisao: reabrindo ? null : new Date(),
          motivoRejeicao: pedido.motivo ?? null,
          comentarioDecisao: reabrindo ? null : comentario,
        },
      });
      if (count === 0) throw new ConflictException('a sugestão mudou durante a decisão');
      await tx.decisaoSugestao.create({
        data: { idEvento: id, decisor, decisao: pedido.acao, motivo: pedido.motivo ?? null, comentario },
      });
      return {
        anterior: atual,
        decidida: await tx.eventoContratual.findUniqueOrThrow({ where: { id }, include: incluir }),
      };
    });
    if (pedido.acao === 'APROVAR' || anterior === 'APROVADO') await this.auditoria.auditar(cdContrato);
    return sugestaoPublica(decidida);
  }

  private async localizar(id: number, regional?: string): Promise<{ cdContrato: string }> {
    if (!Number.isInteger(id) || id < 1 || id > MAIOR_ID) throw naoEncontrada();
    const sugestao = await this.prisma.eventoContratual.findFirst({
      where: { id, origem: 'IA', ...(regional !== undefined && { contrato: { cdRegional: regional } }) },
      select: { cdContrato: true },
    });
    if (!sugestao) throw naoEncontrada();
    return sugestao;
  }
}
