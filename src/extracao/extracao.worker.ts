import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from "@nestjs/common";
import { ExtracaoService } from "./extracao.service";

const INTERVALO_MS = 10000;

@Injectable()
export class ExtracaoWorker
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ExtracaoWorker.name);
  private relogio?: NodeJS.Timeout;

  constructor(private readonly extracao: ExtracaoService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.extracao.liberarPresos();
    this.relogio = setInterval(() => this.rodar(), INTERVALO_MS);
    this.rodar();
  }

  onApplicationShutdown(): void {
    clearInterval(this.relogio);
  }

  private rodar(): void {
    this.extracao
      .liberarPresos()
      .then(() => this.extracao.processarPendentes())
      .catch((erro: unknown) => {
        this.logger.error(
          erro instanceof Error
            ? erro.name
            : "falha no processador de extração",
        );
      });
  }
}
