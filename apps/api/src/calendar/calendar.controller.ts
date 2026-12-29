import { Controller, Get } from '@nestjs/common';
import { type CalendarDto, type CalendarQuery, calendarQuerySchema } from '@notch/shared';
import { CurrentUser } from '../auth/decorators.js';
import type { AuthUser } from '../auth/request-auth.js';
import { ZodQuery } from '../common/pipes/zod-validation.pipe.js';
import { CalendarService } from './calendar.service.js';

@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  /** `from` … `to` (YYYY-MM-DD, at most 62 days): a month on Logs, a week on Today. */
  @Get()
  between(
    @CurrentUser() user: AuthUser,
    @ZodQuery(calendarQuerySchema) query: CalendarQuery,
  ): Promise<CalendarDto> {
    return this.calendar.between(user, query.from, query.to);
  }
}
