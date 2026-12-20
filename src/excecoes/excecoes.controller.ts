import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { Papeis, Usuario } from '../auth/decorators';
import { escopoDaRegional } from '../auth/escopo-da-regional';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { DecidirDto } from '../decisoes/decidir.dto';
import { DecisoesService } from '../decisoes/decisoes.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { AuditoriaService } from './auditoria.service';
import { dinheiro, excecaoPublica } from './excecao-publica';
import { ContratoParamDto } from './dto/contrato-param.dto';
import { ListarExcecoesDto } from './dto/listar-excecoes.dto';

const filtrosDoEscopo = (filtros: ListarExcecoesDto, usuario: UsuarioAutenticado): ListarExcecoesDto => {
  if (usuario.papel === 'AUDITOR' && filtros.cdRegional !== undefined) {
    throw new BadRequestException('cdRegional não é aceito para auditor');
  }
  const cdRegional = escopoDaRegional(usuario, filtros.cdRegional);
  return { ...filtros, ...(cdRegional !== undefined && { cdRegional }) };
};

@Controller()
export class ExcecoesController {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly decisoes: DecisoesService,
    private readonly workspace: WorkspaceService,
  ) {}

  @Get('excecoes/:id/workspace')
  @Papeis('AUDITOR', 'GESTOR')
  montarWorkspace(@Param('id', ParseIntPipe) id: number, @Usuario() usuario: UsuarioAutenticado) {
    return this.workspace.montar(id, escopoDaRegional(usuario));
  }

  @Post('excecoes/:id/decisoes')
  @Papeis('AUDITOR')
  decidir(
    @Param('id', ParseIntPipe) id: number,
    @Body() pedido: DecidirDto,
    @Usuario() usuario: UsuarioAutenticado,
  ) {
    return this.decisoes.decidir(id, pedido, usuario.sub, escopoDaRegional(usuario));
  }

  @Get('excecoes/:id/decisoes')
  @Papeis('AUDITOR', 'GESTOR')
  historico(@Param('id', ParseIntPipe) id: number, @Usuario() usuario: UsuarioAutenticado) {
    return this.decisoes.historico(id, escopoDaRegional(usuario));
  }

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
    return linhas.map(excecaoPublica);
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
