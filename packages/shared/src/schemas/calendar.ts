import { z } from 'zod';
import { isLocalDate, type LocalDate, localDateSchema } from '../dates/local-date.js';
import { daysBetween } from '../dates/week.js';

/** A month on Logs (31 days), with room for a range that spans two months' edges. */
export const CALENDAR_MAX_DAYS = 62;

/** Why `from` … `to` isn't a valid calendar range, or null. */
export function calendarRangeIssue(from: LocalDate, to: LocalDate): string | null {
  if (from > to) {
    return '`from` is after `to`';
  }
  if (daysBetween(from, to) >= CALENDAR_MAX_DAYS) {
    return `At most ${CALENDAR_MAX_DAYS} days`;
  }
  return null;
}

export const calendarQuerySchema = z
  .object({ from: localDateSchema, to: localDateSchema })
  .superRefine(({ from, to }, ctx) => {
    // A bad date already failed (refine issues don't stop zod); don't do date maths on it.
    const message = isLocalDate(from) && isLocalDate(to) ? calendarRangeIssue(from, to) : null;
    if (message) {
      ctx.addIssue({ code: 'custom', message });
    }
  });
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;
