import { Controller, Delete, HttpCode, HttpStatus, Put } from '@nestjs/common';
import { type DayNoteDto, type LocalDate, type PutNoteInput, putNoteSchema } from '@notch/shared';
import { CurrentUser } from '../auth/decorators.js';
import type { AuthUser } from '../auth/request-auth.js';
import { DateParam } from '../common/pipes/date-param.js';
import { ZodBody } from '../common/pipes/zod-validation.pipe.js';
import { NotesService } from './notes.service.js';

/** Notes are read with `GET /calendar`. */
@Controller('notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Put(':date')
  put(
    @CurrentUser() user: AuthUser,
    @DateParam() date: LocalDate,
    @ZodBody(putNoteSchema) body: PutNoteInput,
  ): Promise<DayNoteDto> {
    return this.notes.put(user.id, date, body.text);
  }

  @Delete(':date')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentUser() user: AuthUser, @DateParam() date: LocalDate): Promise<void> {
    await this.notes.delete(user.id, date);
  }
}
