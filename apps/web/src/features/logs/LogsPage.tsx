import {
  addMonths,
  isLocalMonth,
  type LocalDate,
  type LocalMonth,
  monthOf,
  monthRange,
} from '@notch/shared';
import { ChevronLeft, ChevronRight, List, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useCalendar } from '@/features/calendar/hooks';
import { MarkLegend } from '@/features/calendar/Mark';
import { AddHabitDialog } from '@/features/habits/AddHabitDialog';
import { useHabits } from '@/features/habits/hooks';
import { TodoList } from '@/features/todos/TodoList';
import { monthText } from '@/lib/stats-format';
import { useToday } from '@/lib/use-today';
import { type MonthBounds, monthBounds, monthParam } from './logs-model';
import { MonthGrid } from './MonthGrid';

/**
 * `/logs?month=YYYY-MM`: a month of every habit, day by day, with the day notes and the month's
 * to-dos. The last 7 days can be changed in place. Defaults to this month.
 */
export default function LogsPage() {
  const today = useToday();
  const habits = useHabits(true);
  const [params, setParams] = useSearchParams();
  const param = params.get('month');

  if (habits.data?.length === 0) {
    return <NoLogs />;
  }
  const current = monthOf(today);
  const bounds = habits.data
    ? monthBounds(
        habits.data.map((habit) => habit.startDate),
        today,
      )
    : null;
  // Until the habits (and so the bounds) are in, a well-formed month is taken at its word.
  const month = bounds
    ? monthParam(param, bounds)
    : param !== null && isLocalMonth(param)
      ? param
      : null;
  // A month outside the bounds (or not a month) shows this one instead.
  if (param !== null && month === null && (bounds || !isLocalMonth(param))) {
    return <Navigate to="/logs" replace />;
  }

  const go = (next: LocalMonth) => setParams(next === current ? {} : { month: next });
  return (
    <Month
      key={month ?? current}
      month={month ?? current}
      today={today}
      bounds={bounds}
      onNavigate={go}
    />
  );
}

function Month({
  month,
  today,
  bounds,
  onNavigate,
}: {
  month: LocalMonth;
  today: LocalDate;
  bounds: MonthBounds | null;
  onNavigate: (month: LocalMonth) => void;
}) {
  const range = monthRange(month);
  const calendar = useCalendar(range.from, range.to);
  const [showArchived, setShowArchived] = useState(false);
  const switchId = useId();
  const all = calendar.data?.habits ?? [];
  const shown = all.filter((habit) => showArchived || !habit.archived);
  const hasArchived = all.some((habit) => habit.archived);

  return (
    <>
      <PageHeader
        title="Logs"
        actions={<MonthPager month={month} bounds={bounds} onNavigate={onNavigate} />}
      />
      <MarkLegend className="mb-4 px-1" />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {calendar.isPending ? (
            <Skeleton
              className="h-[40rem] rounded-3xl"
              aria-busy="true"
              aria-label="Loading logs"
            />
          ) : calendar.isError ? (
            <EmptyState
              icon={TriangleAlert}
              title="Couldn't load your logs"
              action={
                <Button variant="outline" onClick={() => void calendar.refetch()}>
                  Try again
                </Button>
              }
            >
              Check your connection and try again.
            </EmptyState>
          ) : shown.length === 0 ? (
            <EmptyState icon={List} title={`No habits in ${monthText(month)}`}>
              {all.length > 0
                ? 'The habits of this month are archived. Turn on “Show archived” to see them.'
                : 'Try another month.'}
            </EmptyState>
          ) : (
            <MonthGrid month={month} today={today} habits={shown} notes={calendar.data.notes} />
          )}
          {hasArchived && (
            <div className="flex items-center gap-2 px-1">
              <Switch id={switchId} checked={showArchived} onCheckedChange={setShowArchived} />
              <Label htmlFor={switchId}>Show archived</Label>
            </div>
          )}
        </div>

        <aside className="flex flex-col gap-3" aria-label="To-dos and help">
          <TodoList month={month} />
          <EditingCard />
        </aside>
      </div>
    </>
  );
}

/** ‹ December 2026 ›, from the first habit's month up to next month. */
function MonthPager({
  month,
  bounds,
  onNavigate,
}: {
  month: LocalMonth;
  bounds: MonthBounds | null;
  onNavigate: (month: LocalMonth) => void;
}) {
  return (
    <div className="flex items-center gap-0.5 rounded-full bg-card p-1 sm:gap-1">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Previous month"
        disabled={!bounds || month <= bounds.first}
        onClick={() => onNavigate(addMonths(month, -1))}
      >
        <ChevronLeft />
      </Button>
      <span className="min-w-32 text-center text-sm font-medium tabular-nums" aria-live="polite">
        {monthText(month)}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Next month"
        disabled={!bounds || month >= bounds.last}
        onClick={() => onNavigate(addMonths(month, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

function EditingCard() {
  return (
    <section aria-label="Editing" className="flex flex-col gap-2 rounded-3xl bg-card p-5 text-sm">
      <h2 className="text-[0.9375rem] font-semibold">Editing</h2>
      <p className="text-muted-foreground">
        Tap a mark from the last 7 days to change it. Older days are locked.
      </p>
      <p className="text-muted-foreground">
        A line under Sunday closes each week. Weekly habits count Monday to Sunday.
      </p>
    </section>
  );
}

/** No habits, so nothing to log yet: a way to make the first one. */
function NoLogs() {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader title="Logs" />
      <EmptyState
        icon={List}
        title="No logs yet"
        action={<Button onClick={() => setAdding(true)}>Create a habit</Button>}
      >
        Your days fill in here once you have a habit to log.
      </EmptyState>
      <AddHabitDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}
