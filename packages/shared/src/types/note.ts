import type { LocalDate } from '../dates/local-date.js';

/** A user's note on one day. */
export interface DayNoteDto {
  date: LocalDate;
  text: string;
}
