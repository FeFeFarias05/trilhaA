import { BadRequestException, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Roles, CurrentUser } from '../auth/decorators';
import { regionScope } from '../auth/region-scope';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { AuditService } from './audit.service';
import { money, publicException } from './public-exception';
import { ContractParamDto } from './dto/contract-param.dto';
import { ListExceptionsDto } from './dto/list-exceptions.dto';

const scopedFilters = (filters: ListExceptionsDto, user: AuthenticatedUser): ListExceptionsDto => {
  if (user.role === 'AUDITOR' && filters.regionCode !== undefined) {
    throw new BadRequestException('regionCode não é aceito para auditor');
  }
  const regionCode = regionScope(user, filters.regionCode);
  return { ...filters, ...(regionCode !== undefined && { regionCode }) };
};

@Controller()
export class ExceptionsController {
  constructor(private readonly auditService: AuditService) {}

  @Post('audit/:contractCode')
  @HttpCode(200)
  @Roles('AUDITOR')
  async audit(@Param() { contractCode }: ContractParamDto, @CurrentUser() user: AuthenticatedUser) {
    const { exceptions, pendingItems } = await this.auditService.audit(contractCode, regionScope(user));
    return {
      exceptions: exceptions.map((e) => ({
        ...e,
        chargedAmount: money(e.chargedAmount),
        dueAmount: money(e.dueAmount),
        difference: money(e.difference),
      })),
      pendingItems,
    };
  }

  @Get('exceptions')
  @Roles('AUDITOR', 'MANAGER')
  async list(@Query() filters: ListExceptionsDto, @CurrentUser() user: AuthenticatedUser) {
    const rows = await this.auditService.list(scopedFilters(filters, user));
    return rows.map(publicException);
  }

  @Get('pending-items')
  @Roles('AUDITOR', 'MANAGER')
  async listPendingItems(@Query() filters: ListExceptionsDto, @CurrentUser() user: AuthenticatedUser) {
    const rows = await this.auditService.listPendingItems(scopedFilters(filters, user));
    return rows.map((p) => ({
      id: p.id,
      contractCode: p.contractCode,
      regionCode: p.contract.regionCode,
      movementId: p.movementId,
      miroDocNumber: p.movement.miroDocNumber,
      line: p.movement.line,
      measurementRefId: p.movement.measurementRefId,
      reason: p.reason,
    }));
  }
}
