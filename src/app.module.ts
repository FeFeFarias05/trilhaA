import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { IngestaoModule } from './ingestao/ingestao.module';
import { PrismaModule } from './prisma/prisma.module';
import { SaldoModule } from './saldo/saldo.module';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateEnv, isGlobal: true }),
    PrismaModule,
    HealthModule,
    IngestaoModule,
    SaldoModule,
  ],
})
export class AppModule {}
