import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser, Roles } from '../auth/decorators';
import { regionScope } from '../auth/region-scope';
import { WorkspaceService } from './workspace.service';

@Controller('exceptions/:id/workspace')
export class WorkspaceController {
  constructor(private readonly workspace: WorkspaceService) {}

  @Get()
  @Roles('AUDITOR', 'MANAGER')
  build(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.workspace.build(id, regionScope(user));
  }
}
