import { Module } from '@nestjs/common';
import { BalanceModule } from '../balance/balance.module';
import { AuditService } from './audit.service';
import { DetectorRegistry } from './detector-registry';
import { ExceptionsController } from './exceptions.controller';

@Module({
  imports: [BalanceModule],
  controllers: [ExceptionsController],
  providers: [AuditService, DetectorRegistry],
  exports: [AuditService, DetectorRegistry],
})
export class ExceptionsModule {}
