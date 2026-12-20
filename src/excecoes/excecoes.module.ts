import { Module } from '@nestjs/common';
import { SaldoModule } from '../saldo/saldo.module';
import { AuditoriaService } from './auditoria.service';
import { ExcecoesController } from './excecoes.controller';
import { RegistroDetectores } from './registro-detectores';

@Module({
  imports: [SaldoModule],
  controllers: [ExcecoesController],
  providers: [AuditoriaService, RegistroDetectores],
  exports: [RegistroDetectores],
})
export class ExcecoesModule {}
