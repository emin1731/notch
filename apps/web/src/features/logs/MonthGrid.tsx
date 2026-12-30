import {
  type CalendarHabit,
  type DayNoteDto,
  type HeatmapDay,
  isoWeekday,
  type LocalDate,
  type LocalMonth,
  monthDays,
} from '@notch/shared';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { MarkCell } from './MarkCell';
import { NoteCell } from './NoteCell';

const utc = (date: LocalDate) => new Date(`${date}T00:00:00Z`);
const weekday = (date: LocalDate, style: 'narrow' | 'long') =>
  utc(date).toLocaleDateString(undefined, { weekday: style, timeZone: 'UTC' });

/** The day and note columns stay put while the habits scroll sideways (phones). */
const DAY_COLUMN = 'sticky left-0 z-10 w-14 min-w-14';
const NOTE_COLUMN = 'sticky left-14 z-10 w-32 min-w-32 sm:w-56 sm:min-w-56';

/**
 * A month on one screen: a row per day (the 1st on top), a column per habit, a rule under every
 * Sunday. Today's row stands out; days to come stay empty but take notes.
 */
export function MonthGrid({
  month,
  today,
  habits,
  notes,
}: {
  month: LocalMonth;
  today: LocalDate;
  habits: readonly CalendarHabit[];
  notes: readonly DayNoteDto[];
}) {
  const dates = monthDays(month);
  const noteByDate = new Map(notes.map((note) => [note.date, note.text]));
  const columns = habits.map((habit) => ({
    habit,
    byDate: new Map<LocalDate, HeatmapDay>(habit.days.map((day) => [day.date, day])),
  }));

  return (
    <div className="overflow-x-auto rounded-3xl bg-card px-2 py-3 sm:px-4">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Each habit, day by day, with the day’s note</caption>
        <thead>
          <tr>
            <th
              scope="col"
              className={cn(
                DAY_COLUMN,
                'bg-card px-2 pb-3 text-left align-bottom text-xs font-medium text-muted-foreground',
              )}
            >
              Day
            </th>
            <th
              scope="col"
              className={cn(
                NOTE_COLUMN,
                'bg-card px-2 pb-3 text-left align-bottom text-xs font-medium text-muted-foreground',
              )}
            >
              Note
            </th>
            {columns.map(({ habit }) => (
              <th
                key={habit.habitId}
                scope="col"
                className="h-28 w-10 min-w-10 px-1 pb-3 align-bottom"
              >
                <Link
                  to={`/habits/${habit.habitId}`}
                  title={habit.name}
                  className="mx-auto block max-h-24 truncate rounded-sm text-xs font-medium [writing-mode:vertical-rl] hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none rotate-180"
                >
                  {habit.name}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dates.map((date) => {
            const isToday = date === today;
            const future = date > today;
            const sunday = isoWeekday(date) === 7 && date !== dates.at(-1);
            const rowFill = isToday ? 'bg-highlight' : 'bg-card';
            const cell = cn('py-1', sunday && 'border-b border-border', isToday && 'bg-highlight');
            return (
              <tr key={date} aria-current={isToday ? 'date' : undefined}>
                <th
                  scope="row"
                  className={cn(
                    DAY_COLUMN,
                    rowFill,
                    cell,
                    'px-2 text-left font-normal whitespace-nowrap tabular-nums',
                    isToday && 'rounded-l-lg',
                  )}
                >
                  <abbr
                    title={weekday(date, 'long')}
                    className="mr-2 inline-block w-3 text-xs text-muted-foreground no-underline"
                  >
                    {weekday(date, 'narrow')}
                  </abbr>
                  <span
                    className={cn('font-semibold', future && 'font-normal text-muted-foreground')}
                  >
                    {Number(date.slice(8))}
                  </span>
                </th>
                <td className={cn(NOTE_COLUMN, rowFill, cell, 'px-1')}>
                  <NoteCell date={date} today={today} text={noteByDate.get(date) ?? ''} />
                </td>
                {columns.map(({ habit, byDate }, index) => (
                  <td
                    key={habit.habitId}
                    className={cn(
                      cell,
                      'px-1',
                      isToday && index === columns.length - 1 && 'rounded-r-lg',
                    )}
                  >
                    <MarkCell habit={habit} date={date} day={byDate.get(date)} today={today} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
