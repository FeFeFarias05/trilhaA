import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from './auditoria.service';
import { ContratoParamDto } from './dto/contrato-param.dto';
import { ListarExcecoesDto } from './dto/listar-excecoes.dto';

const dinheiro = (v: Prisma.Decimal | null): string | null =>
  v === null ? null : v.decimalPlaces() <= 2 ? v.toFixed(2) : v.toString();

@Controller()
export class ExcecoesController {
  constructor(private readonly auditoria: AuditoriaService) {}

  @Post('auditoria/:cdContrato')
  @HttpCode(200)
  async auditar(@Param() { cdContrato }: ContratoParamDto) {
    const { excecoes, pendencias } = await this.auditoria.auditar(cdContrato);
    return {
      excecoes: excecoes.map((e) => ({
        ...e,
        valorCobrado: dinheiro(e.valorCobrado),
        valorDevido: dinheiro(e.valorDevido),
        diferenca: dinheiro(e.diferenca),
      })),
      pendencias,
    };
  }

  @Get('excecoes')
  async listar(@Query() filtros: ListarExcecoesDto) {
    const linhas = await this.auditoria.listar(filtros);
    return linhas.map((e) => ({
      id: e.id,
      cdContrato: e.cdContrato,
      idMovimento: e.idMovimento,
      codigo: e.codigo,
      gravidade: e.gravidade,
      sentido: e.sentido,
      valorCobrado: dinheiro(e.valorCobrado),
      valorDevido: dinheiro(e.valorDevido),
      diferenca: dinheiro(e.diferenca),
      status: e.status,
      memoriaCalculo: e.memoriaCalculo,
    }));
  }

  @Get('pendencias')
  async listarPendencias(@Query() filtros: ListarExcecoesDto) {
    const linhas = await this.auditoria.listarPendencias(filtros);
    return linhas.map((p) => ({
      id: p.id,
      cdContrato: p.cdContrato,
      idMovimento: p.idMovimento,
      nrDocMiro: p.movimento.nrDocMiro,
      linha: p.movimento.linha,
      idBoletimRef: p.movimento.idBoletimRef,
      motivo: p.motivo,
    }));
  }
}
