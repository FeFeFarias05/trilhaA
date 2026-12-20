import { Module } from '@nestjs/common';
import { IngestaoService } from './ingestao.service';

@Module({
  providers: [IngestaoService],
  exports: [IngestaoService],
})
export class IngestaoModule {}
