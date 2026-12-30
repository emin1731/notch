import {
  type CalendarDto,
  type HeatmapDay,
  type LocalDate,
  monthOf,
  monthStart,
  weekRange,
  weekStartOf,
} from '@notch/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { Mark } from '@/features/calendar/Mark';
import { markLabel, markOf } from '@/features/calendar/mark-model';
import { cn } from '@/lib/utils';

const utc = (date: LocalDate) => new Date(`${date}T00:00:00Z`);
const weekday = (date: LocalDate, weekdayStyle: 'narrow' | 'long') =>
  utc(date).toLocaleDateString(undefined, { weekday: weekdayStyle, timeZone: 'UTC' });
/** "Dec 28 – Jan 3": a week never needs its year. */
function weekText(from: LocalDate, to: LocalDate): string {
  const format = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  // formatRange adds the years when they differ, so the week of New Year is joined by hand.
  return from.slice(0, 4) === to.slice(0, 4)
    ? format.formatRange(utc(from), utc(to))
    : `${format.format(utc(from))} – ${format.format(utc(to))}`;
}
const monthName = (date: LocalDate) =>
  utc(monthStart(monthOf(date))).toLocaleDateString(undefined, {
    month: 'long',
    timeZone: 'UTC',
  });

/**
 * Every habit across the week of `date`, Monday to Sunday, as marks; the day shown on Today stands
 * out. Hidden when there's nothing to show or it couldn't load: the habits above still work.
 */
export function WeekCard({
  date,
  today,
  calendar,
}: {
  date: LocalDate;
  today: LocalDate;
  calendar: UseQueryResult<CalendarDto>;
}) {
  if (calendar.isPending) {
    return <Skeleton className="h-64 rounded-3xl" aria-busy="true" aria-label="Loading the week" />;
  }
  const habits = calendar.data?.habits.filter((habit) => !habit.archived) ?? [];
  if (habits.length === 0) {
    return null;
  }
  const days = weekRange(weekStartOf(date));

  return (
    <section aria-label="This week, day by day" className="rounded-3xl bg-card p-5">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[0.9375rem] font-semibold">This week</h2>
        <span className="text-xs text-muted-foreground">{weekText(days[0]!, days[6]!)}</span>
      </header>
      <table className="w-full border-separate border-spacing-y-1.5 text-[0.8125rem]">
        <caption className="sr-only">Each habit this week</caption>
        <thead>
          <tr>
            <th scope="col" className="sr-only">
              Habit
            </th>
            {days.map((day) => (
              <th
                key={day}
                scope="col"
                className={cn(
                  'w-5 pb-0.5 text-center text-xs font-medium',
                  day === date ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                <abbr title={weekday(day, 'long')} className="no-underline">
                  {weekday(day, 'narrow')}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {habits.map((habit) => {
            const byDate = new Map<LocalDate, HeatmapDay>(habit.days.map((day) => [day.date, day]));
            const context = { habit, weekly: habit.scheduleType === 'TIMES_PER_WEEK', today };
            return (
              <tr key={habit.habitId}>
                <th scope="row" className="max-w-0 pr-2 text-left font-normal">
                  <Link
                    to={`/habits/${habit.habitId}`}
                    className="block truncate rounded-sm hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {habit.name}
                  </Link>
                </th>
                {days.map((day) => {
                  const entry = byDate.get(day);
                  return (
                    <td key={day} className="text-center">
                      <Mark
                        kind={markOf(entry, context)}
                        label={markLabel(entry, day, context)}
                        className="size-3.5 align-middle"
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <Link
        to={`/logs?month=${monthOf(date)}`}
        className="mt-3 inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        Open {monthName(date)}
        <ArrowRight className="size-3" aria-hidden="true" />
      </Link>
    </section>
  );
}
