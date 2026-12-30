import type { HeatmapDay, LocalDate } from '@notch/shared';
import { type DayContext, dayLabel } from '@/features/stats/heatmap-model';
import { shortDate } from '@/lib/stats-format';

/** What a day looks like in a habit's row on Logs and Today's week card. */
export type MarkKind = 'done' | 'partly' | 'missed' | 'open' | 'bonus' | 'blank';

export interface MarkContext {
  /** Weekly habits aren't due on any one day, so an empty day is blank, never missed. */
  weekly: boolean;
  today: LocalDate;
}

/**
 * The day's mark. `undefined` (before the habit started, after it was archived, or a day still to
 * come) is blank, like a day the habit wasn't due.
 */
export function markOf(day: HeatmapDay | undefined, { weekly, today }: MarkContext): MarkKind {
  if (!day) {
    return 'blank';
  }
  if (!day.scheduled) {
    return day.value > 0 ? 'bonus' : 'blank';
  }
  if (day.hit) {
    return 'done';
  }
  if (day.value > 0) {
    return 'partly';
  }
  if (weekly) {
    return 'blank';
  }
  return day.date === today ? 'open' : 'missed';
}

/** The legend's words, in the legend's order. */
export const MARK_LEGEND: { kind: Exclude<MarkKind, 'blank'>; label: string }[] = [
  { kind: 'done', label: 'Done' },
  { kind: 'partly', label: 'Partly' },
  { kind: 'missed', label: 'Missed' },
  { kind: 'open', label: 'Still open today' },
  { kind: 'bonus', label: 'Bonus' },
];

/**
 * A cell's accessible name: the day's status in words ("Tue, Dec 22: missed"), or, with no day,
 * whether it's still to come or before the habit (or after it was archived).
 */
export function markLabel(
  day: HeatmapDay | undefined,
  date: LocalDate,
  context: DayContext,
): string {
  if (day) {
    return dayLabel(day, context);
  }
  return `${shortDate(date)}: ${date > context.today ? 'still to come' : 'not tracked'}`;
}
