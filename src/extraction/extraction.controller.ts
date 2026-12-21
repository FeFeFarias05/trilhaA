import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser, Roles } from '../auth/decorators';
import { regionScope } from '../auth/region-scope';
import { AttachmentIdParamDto } from './attachment-id-param.dto';
import { ExtractionService } from './extraction.service';

@Controller('extraction')
export class ExtractionController {
  constructor(private readonly extraction: ExtractionService) {}

  @Get('failures')
  @Roles('AUDITOR', 'MANAGER')
  failures(@CurrentUser() user: AuthenticatedUser) {
    return this.extraction.failures(regionScope(user));
  }

  @Post('documents/:attachmentId/retry')
  @HttpCode(200)
  @Roles('AUDITOR')
  retry(@Param() { attachmentId }: AttachmentIdParamDto, @CurrentUser() user: AuthenticatedUser) {
    return this.extraction.retry(attachmentId, regionScope(user));
  }
}
