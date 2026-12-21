import { Controller, Get, Param } from '@nestjs/common';
import { Roles, CurrentUser } from '../auth/decorators';
import { regionScope } from '../auth/region-scope';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { ContractsService } from './contracts.service';

@Controller('contracts')
export class ContractsController {
  constructor(private readonly contracts: ContractsService) {}

  @Get(':contractCode/context')
  @Roles('AUDITOR', 'MANAGER')
  context(@Param('contractCode') contractCode: string, @CurrentUser() user: AuthenticatedUser) {
    return this.contracts.context(contractCode, regionScope(user));
  }
}
