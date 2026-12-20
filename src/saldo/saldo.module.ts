import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SaldoService } from './saldo.service';

@Module({
  imports: [PrismaModule],
  providers: [SaldoService],
  exports: [SaldoService],
})
export class SaldoModule {}
