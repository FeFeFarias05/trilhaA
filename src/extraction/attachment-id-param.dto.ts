import { Matches } from 'class-validator';

export class AttachmentIdParamDto {
  @Matches(/^[A-Za-z0-9-]{1,60}$/)
  attachmentId!: string;
}
