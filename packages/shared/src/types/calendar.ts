import type { LocalDate } from '../dates/local-date.js';
import type { HabitType, ScheduleType } from '../enums.js';
import type { HeatmapDay } from '../stats/series.js';
import type { DayNoteDto } from './note.js';

/** One habit's row: its days in the range, up to today. */
export interface CalendarHabit {
  habitId: string;
  name: string;
  type: HabitType;
  unit: string | null;
  scheduleType: ScheduleType;
  startDate: LocalDate;
  /** Archived habits come too, with the days they had; the client decides whether to show them. */
  archived: boolean;
  /** From the habit's start (or the range's) to its archive date, the range's end or today. */
  days: HeatmapDay[];
}

/** Every habit day by day over `from` … `to`, with the notes: Logs' month and Today's week. */
export interface CalendarDto {
  from: LocalDate;
  to: LocalDate;
  /** Habits active at some point in the range, in habit order. */
  habits: CalendarHabit[];
  /** Oldest first. */
  notes: DayNoteDto[];
}
