import { BadRequestException, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Papeis, Usuario } from '../auth/decorators';
import { escopoDaRegional } from '../auth/escopo-da-regional';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { AuditoriaService } from './auditoria.service';
import { ContratoParamDto } from './dto/contrato-param.dto';
import { ListarExcecoesDto } from './dto/listar-excecoes.dto';

const dinheiro = (v: Prisma.Decimal | null): string | null =>
  v === null ? null : v.decimalPlaces() <= 2 ? v.toFixed(2) : v.toString();

const filtrosDoEscopo = (filtros: ListarExcecoesDto, usuario: UsuarioAutenticado): ListarExcecoesDto => {
  if (usuario.papel === 'AUDITOR' && filtros.cdRegional !== undefined) {
    throw new BadRequestException('cdRegional não é aceito para auditor');
  }
  const cdRegional = escopoDaRegional(usuario, filtros.cdRegional);
  return { ...filtros, ...(cdRegional !== undefined && { cdRegional }) };
};

@Controller()
export class ExcecoesController {
  constructor(private readonly auditoria: AuditoriaService) {}

  @Post('auditoria/:cdContrato')
  @HttpCode(200)
  @Papeis('AUDITOR')
  async auditar(@Param() { cdContrato }: ContratoParamDto, @Usuario() usuario: UsuarioAutenticado) {
    const { excecoes, pendencias } = await this.auditoria.auditar(cdContrato, escopoDaRegional(usuario));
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
  @Papeis('AUDITOR', 'GESTOR')
  async listar(@Query() filtros: ListarExcecoesDto, @Usuario() usuario: UsuarioAutenticado) {
    const linhas = await this.auditoria.listar(filtrosDoEscopo(filtros, usuario));
    return linhas.map((e) => ({
      id: e.id,
      cdContrato: e.cdContrato,
      cdRegional: e.contrato.cdRegional,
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
  @Papeis('AUDITOR', 'GESTOR')
  async listarPendencias(@Query() filtros: ListarExcecoesDto, @Usuario() usuario: UsuarioAutenticado) {
    const linhas = await this.auditoria.listarPendencias(filtrosDoEscopo(filtros, usuario));
    return linhas.map((p) => ({
      id: p.id,
      cdContrato: p.cdContrato,
      cdRegional: p.contrato.cdRegional,
      idMovimento: p.idMovimento,
      nrDocMiro: p.movimento.nrDocMiro,
      linha: p.movimento.linha,
      idBoletimRef: p.movimento.idBoletimRef,
      motivo: p.motivo,
    }));
  }
}
