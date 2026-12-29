import type { LocalDate } from '../dates/local-date.js';
import type { HabitType, ScheduleType, TimeOfDay } from '../enums.js';

export interface HabitDto {
  id: string;
  coreId: string;
  name: string;
  type: HabitType;
  unit: string | null;
  /** Count units, or seconds for durations. Always 1 for toggles. */
  targetValue: number;
  scheduleType: ScheduleType;
  daysOfWeek: number[];
  timesPerWeek: number | null;
  /** DAILY only: due every N days (1 = every day). */
  intervalDays: number | null;
  timeOfDay: TimeOfDay;
  longestStreak: number;
  startDate: LocalDate;
  sortOrder: number;
  archivedAt: string | null;
}

export interface HabitDetailDto extends HabitDto {
  /** As of the local today. */
  currentStreak: number;
}
