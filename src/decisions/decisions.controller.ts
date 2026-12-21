import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser, Roles } from '../auth/decorators';
import { regionScope } from '../auth/region-scope';
import { DecideDto } from './decide.dto';
import { DecisionsService } from './decisions.service';

@Controller('exceptions/:id/decisions')
export class DecisionsController {
  constructor(private readonly decisions: DecisionsService) {}

  @Post()
  @Roles('AUDITOR')
  decide(@Param('id', ParseIntPipe) id: number, @Body() request: DecideDto, @CurrentUser() user: AuthenticatedUser) {
    return this.decisions.decide(id, request, user.sub, regionScope(user));
  }

  @Get()
  @Roles('AUDITOR', 'MANAGER')
  history(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.decisions.history(id, regionScope(user));
  }
}
