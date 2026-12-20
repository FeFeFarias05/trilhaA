import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { EnvVars } from '../config/env.validation';
import { PrismaService } from '../prisma/prisma.service';
import { conferir } from './conferir';
import { extrairComGemini } from './gemini';
import { lerPadroes, ORIGEM_MOCK } from './leitor-de-padroes';
import { mascarar } from './mascarar';
import { FalhaExtracao, Sugestao } from './sugestao';

export interface ConfigExtracao {
  modo: 'mock' | 'real';
  chave?: string;
  modelo: string;
  esperasMs: number[];
}

export const configDoAmbiente = (config: ConfigService<EnvVars, true>): ConfigExtracao => ({
  modo: config.get('GEMINI_MODE', { infer: true }),
  chave: config.get('GEMINI_API_KEY', { infer: true }),
  modelo: config.get('GEMINI_MODEL', { infer: true }),
  esperasMs: [2000, 4000],
});

const PRAZO_DA_RESERVA_MS = 5 * 60 * 1000;

const repetir = (codigo: string): boolean =>
  !/^HTTP_4\d\d$/.test(codigo) || codigo === 'HTTP_408' || codigo === 'HTTP_429';

class ReservaPerdida extends Error {}

interface Reserva {
  idAnexo: string;
  hashTexto: string;
  status: 'PROCESSANDO';
}

const hash = (texto: string): string => createHash('sha256').update(texto).digest('hex');

export async function marcarPendentes(tx: Prisma.TransactionClient): Promise<void> {
  const documentos = await tx.documentoGed.findMany({
    orderBy: { idAnexo: 'asc' },
    select: {
      idAnexo: true,
      cdContrato: true,
      conteudoTexto: true,
      extracao: { select: { hashTexto: true } },
    },
  });
  for (const d of documentos) {
    const texto = d.conteudoTexto?.trim();
    const novo = texto ? hash(texto) : null;
    if ((d.extracao?.hashTexto ?? null) === novo) continue;
    const pendente = {
      hashTexto: novo ?? '',
      status: 'PENDENTE' as const,
      tentativas: 0,
      erro: null,
      sugeridos: 0,
      descartes: {},
    };
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${d.cdContrato}))`;
    const pendentes = await tx.eventoContratual.findMany({
      where: { idAnexo: d.idAnexo, origem: 'IA', status: 'SUGERIDO' },
      select: { id: true },
    });
    await tx.eventoContratual.updateMany({
      where: { id: { in: pendentes.map((p) => p.id) } },
      data: { status: 'OBSOLETO' },
    });
    await tx.decisaoSugestao.createMany({
      data: pendentes.map((p) => ({
        idEvento: p.id,
        decisor: 'sistema',
        decisao: 'OBSOLETAR' as const,
        comentario: 'o texto do documento mudou',
      })),
    });
    if (novo === null) {
      await tx.extracaoDocumento.delete({ where: { idAnexo: d.idAnexo } });
      continue;
    }
    await tx.extracaoDocumento.upsert({
      where: { idAnexo: d.idAnexo },
      create: { idAnexo: d.idAnexo, ...pendente },
      update: pendente,
    });
  }
}

@Injectable()
export class ExtracaoService {
  private readonly logger = new Logger(ExtracaoService.name);
  private rodando = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigExtracao,
  ) {}

  get origem(): string {
    return this.config.modo === 'real' ? this.config.modelo : ORIGEM_MOCK;
  }

  async liberarPresos(): Promise<void> {
    await this.prisma.extracaoDocumento.updateMany({
      where: {
        status: 'PROCESSANDO',
        atualizadoEm: { lt: new Date(Date.now() - PRAZO_DA_RESERVA_MS) },
      },
      data: { status: 'PENDENTE' },
    });
  }

  async processarPendentes(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    try {
      for (let r = await this.reservar(); r; r = await this.reservar()) await this.processar(r);
    } finally {
      this.rodando = false;
    }
  }

  async falhas(regional?: string) {
    const linhas = await this.prisma.extracaoDocumento.findMany({
      where: {
        status: 'FALHOU',
        ...(regional !== undefined && {
          documento: { contrato: { cdRegional: regional } },
        }),
      },
      include: {
        documento: { include: { contrato: { select: { cdRegional: true } } } },
      },
      orderBy: { idAnexo: 'asc' },
    });
    return linhas.map((l) => ({
      idAnexo: l.idAnexo,
      cdContrato: l.documento.cdContrato,
      cdRegional: l.documento.contrato.cdRegional,
      nmArquivo: l.documento.nmArquivo,
      tentativas: l.tentativas,
      erro: l.erro,
      atualizadoEm: l.atualizadoEm,
    }));
  }

  async tentarDeNovo(idAnexo: string, regional?: string) {
    const existe = await this.prisma.extracaoDocumento.findFirst({
      where: {
        idAnexo,
        ...(regional !== undefined && {
          documento: { contrato: { cdRegional: regional } },
        }),
      },
      select: { idAnexo: true },
    });
    if (!existe) throw new NotFoundException('documento não encontrado');
    const { count } = await this.prisma.extracaoDocumento.updateMany({
      where: { idAnexo, status: 'FALHOU' },
      data: { status: 'PENDENTE', tentativas: 0, erro: null },
    });
    if (count === 0) throw new ConflictException('o documento não está com falha');
    this.processarPendentes().catch((erro: unknown) =>
      this.logger.error(`processador de extração falhou: ${erro instanceof Error ? erro.name : 'desconhecido'}`),
    );
    return { idAnexo, status: 'PENDENTE' as const };
  }

  private async reservar(): Promise<Reserva | null> {
    for (;;) {
      const proximo = await this.prisma.extracaoDocumento.findFirst({
        where: { status: 'PENDENTE' },
        orderBy: [{ atualizadoEm: 'asc' }, { idAnexo: 'asc' }],
        select: { idAnexo: true, hashTexto: true },
      });
      if (!proximo) return null;
      const { count } = await this.prisma.extracaoDocumento.updateMany({
        where: { ...proximo, status: 'PENDENTE' },
        data: { status: 'PROCESSANDO' },
      });
      if (count === 1) return { ...proximo, status: 'PROCESSANDO' };
    }
  }

  private async extrair(texto: string): Promise<Sugestao[]> {
    if (this.config.modo !== 'real') return lerPadroes(texto);
    return extrairComGemini(this.config.chave ?? '', this.config.modelo, texto);
  }

  private async processar(reserva: Reserva): Promise<void> {
    const { idAnexo } = reserva;
    try {
      await this.extrairDocumento(idAnexo, reserva);
    } catch (erro) {
      if (erro instanceof ReservaPerdida) return;
      this.logger.error(
        `extração de ${idAnexo} falhou: INTERNO (${erro instanceof Error ? erro.name : 'desconhecido'})`,
      );
      await this.prisma.extracaoDocumento.updateMany({
        where: reserva,
        data: { status: 'FALHOU', erro: 'INTERNO' },
      });
    }
  }

  private async extrairDocumento(idAnexo: string, reserva: Reserva): Promise<void> {
    const documento = await this.prisma.documentoGed.findUniqueOrThrow({
      where: { idAnexo },
    });
    const texto = mascarar(documento.conteudoTexto ?? '');
    let sugestoes: Sugestao[] | null = null;
    let codigo = 'DESCONHECIDO';
    let tentativas = 0;
    while (sugestoes === null && tentativas < this.config.esperasMs.length + 1) {
      if (tentativas > 0) await esperar(this.config.esperasMs[tentativas - 1]);
      tentativas += 1;
      try {
        sugestoes = await this.extrair(texto);
      } catch (erro) {
        codigo = erro instanceof FalhaExtracao ? erro.codigo : 'DESCONHECIDO';
        if (!repetir(codigo)) break;
      }
    }
    if (sugestoes === null) {
      this.logger.warn(`extração de ${idAnexo} falhou: ${codigo}`);
      await this.prisma.extracaoDocumento.updateMany({
        where: reserva,
        data: {
          status: 'FALHOU',
          tentativas,
          erro: codigo,
          modelo: this.origem,
        },
      });
      return;
    }
    const encontradas = sugestoes;
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${documento.cdContrato}))`;
      const { count } = await tx.extracaoDocumento.updateMany({
        where: reserva,
        data: {
          status: 'EXTRAIDO',
          tentativas,
          erro: null,
          modelo: this.origem,
        },
      });
      if (count === 0) throw new ReservaPerdida();
      const existentes = await tx.eventoContratual.findMany({
        where: { cdContrato: documento.cdContrato },
      });
      const { aceitas, descartes } = conferir(encontradas, texto, existentes);
      await tx.eventoContratual.createMany({
        data: aceitas.map((s) => ({
          cdContrato: documento.cdContrato,
          idAnexo,
          tipo: s.tipo,
          dtInicio: s.dtInicio ? new Date(`${s.dtInicio}T00:00:00.000Z`) : null,
          dtFim: s.dtFim ? new Date(`${s.dtFim}T00:00:00.000Z`) : null,
          valor: s.valor,
          origem: 'IA' as const,
          status: 'SUGERIDO' as const,
          origemExtracao: this.origem,
          trechoLiteral: s.trecho,
        })),
      });
      await tx.extracaoDocumento.update({
        where: { idAnexo },
        data: { sugeridos: aceitas.length, descartes },
      });
    });
  }
}
