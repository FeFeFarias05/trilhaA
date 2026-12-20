import { Module } from '@nestjs/common';
import { SaldoModule } from '../saldo/saldo.module';
import { AuditoriaService } from './auditoria.service';
import { ExcecoesController } from './excecoes.controller';

@Module({
  imports: [SaldoModule],
  controllers: [ExcecoesController],
  providers: [AuditoriaService],
})
export class ExcecoesModule {}
