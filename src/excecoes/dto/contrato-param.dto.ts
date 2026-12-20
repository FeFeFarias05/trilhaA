import { Matches } from 'class-validator';
import { PADRAO_CODIGO } from './listar-excecoes.dto';

export class ContratoParamDto {
  @Matches(PADRAO_CODIGO)
  cdContrato!: string;
}
