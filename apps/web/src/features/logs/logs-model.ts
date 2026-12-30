import {
  addMonths,
  type CalendarHabit,
  isLocalMonth,
  type LocalDate,
  type LocalMonth,
  monthOf,
} from '@notch/shared';
import { earliestDate } from '@/features/today/today-model';

export interface MonthBounds {
  /** The month of the first habit's start (never after this month). */
  first: LocalMonth;
  /** Next month: its to-dos and notes can be planned. */
  last: LocalMonth;
}

export function monthBounds(startDates: readonly LocalDate[], today: LocalDate): MonthBounds {
  const current = monthOf(today);
  const earliest = startDates.length > 0 ? monthOf(startDates.toSorted()[0]!) : current;
  return { first: earliest < current ? earliest : current, last: addMonths(current, 1) };
}

/** The `?month=` to show, or null when it's missing, malformed or out of bounds. */
export function monthParam(param: string | null, bounds: MonthBounds): LocalMonth | null {
  if (!param || !isLocalMonth(param) || param < bounds.first || param > bounds.last) {
    return null;
  }
  return param;
}

/**
 * Whether a habit's day can be changed from Logs: inside the backfill window (today and the six
 * days before), not before the habit started, and not on an archived habit.
 */
export const isEditableDay = (
  habit: Pick<CalendarHabit, 'startDate' | 'archived'>,
  date: LocalDate,
  today: LocalDate,
) => !habit.archived && date >= habit.startDate && date >= earliestDate(today) && date <= today;
