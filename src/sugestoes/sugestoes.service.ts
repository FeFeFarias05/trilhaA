import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EventoContratual } from '@prisma/client';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { dinheiro } from '../excecoes/excecao-publica';
import { PrismaService } from '../prisma/prisma.service';
import { DecidirSugestaoDto } from './decidir-sugestao.dto';

const MAIOR_ID = 2147483647;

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

export function erroDoPedido(pedido: DecidirSugestaoDto): string | null {
  if (pedido.acao === 'REJEITAR' && !pedido.motivo) return 'rejeitar exige motivo';
  if (pedido.acao === 'APROVAR' && pedido.motivo) return 'aprovar não aceita motivo';
  return null;
}

@Injectable()
export class SugestoesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(regional?: string) {
    const linhas = await this.prisma.eventoContratual.findMany({
      where: { origem: 'IA', status: 'SUGERIDO', ...(regional !== undefined && { contrato: { cdRegional: regional } }) },
      include: incluir,
      orderBy: { id: 'asc' },
    });
    return linhas.map(sugestaoPublica);
  }

  async decidir(id: number, pedido: DecidirSugestaoDto, decisor: string, regional?: string) {
    const erro = erroDoPedido(pedido);
    if (erro) throw new BadRequestException(erro);
    if (!Number.isInteger(id) || id < 1 || id > MAIOR_ID) throw naoEncontrada();
    const sugestao = await this.prisma.eventoContratual.findFirst({
      where: { id, origem: 'IA', ...(regional !== undefined && { contrato: { cdRegional: regional } }) },
      select: { cdContrato: true },
    });
    if (!sugestao) throw naoEncontrada();
    const decidida = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${sugestao.cdContrato}))`;
      const { count } = await tx.eventoContratual.updateMany({
        where: { id, status: 'SUGERIDO' },
        data: {
          status: pedido.acao === 'APROVAR' ? 'APROVADO' : 'REJEITADO',
          decididoPor: decisor,
          dtDecisao: new Date(),
          motivoRejeicao: pedido.motivo ?? null,
          comentarioDecisao: pedido.comentario?.trim() || null,
        },
      });
      if (count === 0) throw new ConflictException('a sugestão já foi decidida');
      return tx.eventoContratual.findUniqueOrThrow({ where: { id }, include: incluir });
    });
    if (pedido.acao === 'APROVAR') await this.auditoria.auditar(sugestao.cdContrato);
    return sugestaoPublica(decidida);
  }
}
