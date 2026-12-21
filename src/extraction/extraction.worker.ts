import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ExtractionService } from './extraction.service';

const INTERVAL_MS = 10000;

@Injectable()
export class ExtractionWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ExtractionWorker.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly extraction: ExtractionService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.extraction.releaseStuck();
    this.timer = setInterval(() => this.tick(), INTERVAL_MS);
    this.tick();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  private tick(): void {
    this.extraction
      .releaseStuck()
      .then(() => this.extraction.processPending())
      .catch((error: unknown) => {
        this.logger.error(error instanceof Error ? error.name : 'extraction processor failed');
      });
  }
}
