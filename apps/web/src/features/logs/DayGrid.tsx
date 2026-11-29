import { addDays, type HeatmapDay, type LocalDate, type OverviewHabitDays } from '@notch/shared';
import { Link } from 'react-router';
import { type DayContext, dayStatus } from '@/features/stats/heatmap-model';
import { shortDate } from '@/lib/stats-format';
import { cn } from '@/lib/utils';

/**
 * Every day of the range (the newest on top) against every habit: a circle filled as far as the
 * day's target was done, hollow when missed, a dot when the habit wasn't due. Days before a habit
 * started (or after it was archived) stay blank.
 */
export function DayGrid({
  habits,
  from,
  to,
  today,
}: {
  habits: readonly OverviewHabitDays[];
  from: LocalDate;
  to: LocalDate;
  today: LocalDate;
}) {
  const dates: LocalDate[] = [];
  for (let date = to; date >= from; date = addDays(date, -1)) {
    dates.push(date);
  }
  const columns = habits.map((habit) => ({
    habit,
    byDate: new Map(habit.days.map((day) => [day.date, day])),
    context: {
      habit,
      weekly: habit.scheduleType === 'TIMES_PER_WEEK',
      today,
    } satisfies DayContext,
  }));

  return (
    <div className="flex flex-col gap-3">
      <Legend />
      <div className="rounded-3xl bg-card p-3 sm:p-6">
        {/* Fills the screen, so the day column and habit names stay put while it scrolls. */}
        <div className="max-h-[calc(100dvh-16rem)] min-h-64 overflow-auto">
          <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Each habit, day by day</caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky top-0 left-0 z-20 bg-card px-2 pb-3 text-left align-bottom text-xs font-medium text-muted-foreground"
                >
                  Day
                </th>
                {columns.map(({ habit }) => (
                  <th
                    key={habit.habitId}
                    scope="col"
                    className="sticky top-0 z-10 w-20 bg-card px-1 pb-3 align-bottom text-xs font-medium"
                  >
                    <Link
                      to={`/habits/${habit.habitId}`}
                      title={habit.name}
                      className="line-clamp-2 rounded-md text-center wrap-break-word hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      {habit.name}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dates.map((date) => (
                <tr key={date}>
                  <th
                    scope="row"
                    className={cn(
                      'sticky left-0 z-10 bg-card px-2 py-1.5 text-left font-normal whitespace-nowrap tabular-nums',
                      date === today ? 'font-medium' : 'text-muted-foreground',
                    )}
                  >
                    {date === today ? 'Today' : shortDate(date)}
                  </th>
                  {columns.map(({ habit, byDate, context }) => {
                    const day = byDate.get(date);
                    return (
                      <td key={habit.habitId} className="px-1 py-1.5">
                        {day && <DayCircle day={day} context={context} />}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** How far the day's target was done, 0 to 1. */
const progressOf = (day: HeatmapDay) =>
  day.hit ? 1 : day.target > 0 ? Math.min(day.value / day.target, 1) : 0;

/** A pie of the foreground colour, `turn` of the way round. */
const pie = (turn: number) => ({
  background: `conic-gradient(var(--foreground) ${Math.round(turn * 360)}deg, transparent 0)`,
});

function DayCircle({ day, context }: { day: HeatmapDay; context: DayContext }) {
  const label = dayStatus(day, context);
  // A weekly habit isn't due on any one day, so an empty day is neutral rather than missed.
  const due = day.scheduled && !(context.weekly && day.value <= 0);
  const progress = progressOf(day);
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="mx-auto flex size-6 items-center justify-center"
    >
      {!due ? (
        <span
          className={cn(
            'rounded-full',
            day.value > 0 ? 'size-2 bg-foreground' : 'size-1.5 bg-muted-foreground/30',
          )}
        />
      ) : (
        <span
          className={cn(
            'size-5 rounded-full border-2',
            progress >= 1 && 'border-foreground bg-foreground',
            progress > 0 && progress < 1 && 'border-foreground',
            progress === 0 && 'border-foreground/20',
            progress === 0 && day.date === context.today && 'border-dashed',
          )}
          style={progress > 0 && progress < 1 ? pie(progress) : undefined}
        />
      )}
    </span>
  );
}

function Legend() {
  const ring = 'inline-block size-3 rounded-full border-2';
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground"
      aria-hidden="true"
    >
      <span className="flex items-center gap-1.5">
        <span className={cn(ring, 'border-foreground bg-foreground')} />
        Done
      </span>
      <span className="flex items-center gap-1.5">
        <span className={cn(ring, 'border-foreground')} style={pie(0.5)} />
        Partly
      </span>
      <span className="flex items-center gap-1.5">
        <span className={cn(ring, 'border-foreground/20')} />
        Missed
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block size-1.5 rounded-full bg-muted-foreground/30" />
        Not due
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block size-2 rounded-full bg-foreground" />
        Bonus
      </span>
    </div>
  );
}
