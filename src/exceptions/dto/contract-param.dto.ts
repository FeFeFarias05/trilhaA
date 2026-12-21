import { Matches } from 'class-validator';
import { CODE_PATTERN } from './list-exceptions.dto';

export class ContractParamDto {
  @Matches(CODE_PATTERN)
  contractCode!: string;
}
