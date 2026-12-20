import { Controller, Get, Param } from '@nestjs/common';
import { Papeis, Usuario } from '../auth/decorators';
import { escopoDaRegional } from '../auth/escopo-da-regional';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { ContratosService } from './contratos.service';

@Controller('contratos')
export class ContratosController {
  constructor(private readonly contratos: ContratosService) {}

  @Get(':cdContrato/contexto')
  @Papeis('AUDITOR', 'GESTOR')
  contexto(@Param('cdContrato') cdContrato: string, @Usuario() usuario: UsuarioAutenticado) {
    return this.contratos.contexto(cdContrato, escopoDaRegional(usuario));
  }
}
