import { Module } from '@nestjs/common';
import { SaldoModule } from '../saldo/saldo.module';
import { DecisoesService } from '../decisoes/decisoes.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { AuditoriaService } from './auditoria.service';
import { ExcecoesController } from './excecoes.controller';
import { RegistroDetectores } from './registro-detectores';

@Module({
  imports: [SaldoModule],
  controllers: [ExcecoesController],
  providers: [AuditoriaService, DecisoesService, WorkspaceService, RegistroDetectores],
  exports: [RegistroDetectores],
})
export class ExcecoesModule {}
