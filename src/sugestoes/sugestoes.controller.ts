import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { Papeis, Usuario } from '../auth/decorators';
import { escopoDaRegional } from '../auth/escopo-da-regional';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { ExtracaoService } from '../extracao/extracao.service';
import { DecidirSugestaoDto } from './decidir-sugestao.dto';
import { SugestoesService } from './sugestoes.service';
import { IdAnexoParamDto } from './id-anexo-param.dto';

@Controller()
export class SugestoesController {
  constructor(
    private readonly sugestoes: SugestoesService,
    private readonly extracao: ExtracaoService,
  ) {}

  @Get('sugestoes')
  @Papeis('AUDITOR', 'GESTOR')
  listar(@Usuario() usuario: UsuarioAutenticado) {
    return this.sugestoes.listar(escopoDaRegional(usuario));
  }

  @Post('sugestoes/:id/decisao')
  @Papeis('AUDITOR')
  decidir(
    @Param('id', ParseIntPipe) id: number,
    @Body() pedido: DecidirSugestaoDto,
    @Usuario() usuario: UsuarioAutenticado,
  ) {
    return this.sugestoes.decidir(id, pedido, usuario.sub, escopoDaRegional(usuario));
  }

  @Get('extracao/falhas')
  @Papeis('AUDITOR', 'GESTOR')
  falhas(@Usuario() usuario: UsuarioAutenticado) {
    return this.extracao.falhas(escopoDaRegional(usuario));
  }

  @Post('extracao/documentos/:idAnexo/tentar-de-novo')
  @HttpCode(200)
  @Papeis('AUDITOR')
  tentarDeNovo(@Param() { idAnexo }: IdAnexoParamDto, @Usuario() usuario: UsuarioAutenticado) {
    return this.extracao.tentarDeNovo(idAnexo, escopoDaRegional(usuario));
  }
}
