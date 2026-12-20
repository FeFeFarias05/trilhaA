import { Matches } from 'class-validator';

export class IdAnexoParamDto {
  @Matches(/^[A-Za-z0-9-]{1,60}$/)
  idAnexo!: string;
}
