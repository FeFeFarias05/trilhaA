import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { validateEnv } from './config/env.validation';
import { ContractsModule } from './contracts/contracts.module';
import { DecisionsModule } from './decisions/decisions.module';
import { ExceptionsModule } from './exceptions/exceptions.module';
import { ExtractionModule } from './extraction/extraction.module';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { SuggestionsModule } from './suggestions/suggestions.module';
import { WorkspaceModule } from './workspace/workspace.module';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateEnv, isGlobal: true }),
    AuthModule,
    PrismaModule,
    HealthModule,
    ExceptionsModule,
    DecisionsModule,
    WorkspaceModule,
    ContractsModule,
    SuggestionsModule,
    ExtractionModule,
  ],
})
export class AppModule {}
