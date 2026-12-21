import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { Roles, CurrentUser } from '../auth/decorators';
import { regionScope } from '../auth/region-scope';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { DecideSuggestionDto, ListSuggestionsDto } from './decide-suggestion.dto';
import { SuggestionsService } from './suggestions.service';

@Controller()
export class SuggestionsController {
  constructor(private readonly suggestions: SuggestionsService) {}

  @Get('suggestions')
  @Roles('AUDITOR', 'MANAGER')
  list(@Query() { state }: ListSuggestionsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.suggestions.list(regionScope(user), state);
  }

  @Get('suggestions/:id/decisions')
  @Roles('AUDITOR', 'MANAGER')
  history(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.suggestions.history(id, regionScope(user));
  }

  @Post('suggestions/:id/decision')
  @Roles('AUDITOR')
  decide(
    @Param('id', ParseIntPipe) id: number,
    @Body() request: DecideSuggestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.suggestions.decide(id, request, user.sub, regionScope(user));
  }
}
