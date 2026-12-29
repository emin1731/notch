import { STATS_RANGES } from '@notch/shared';
import { List, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { AddHabitDialog } from '@/features/habits/AddHabitDialog';
import { useHabits } from '@/features/habits/hooks';
import { useRangeParam, useStatsOverview } from '@/features/stats/hooks';
import { RangeControl } from '@/features/stats/StatParts';
import { dateRangeText } from '@/lib/stats-format';
import { useToday } from '@/lib/use-today';
import { DayGrid } from './DayGrid';

/**
 * Every habit, day by day: what was done, partly done or missed. Shares the stats' data.
 * Archived habits keep their history but only show with "Show archived" on.
 */
export default function LogsPage() {
  const [range, setRange] = useRangeParam(STATS_RANGES, '30d');
  const overview = useStatsOverview(range);
  const habits = useHabits(true);
  const today = useToday();
  const [showArchived, setShowArchived] = useState(false);
  const switchId = useId();

  if (habits.data?.length === 0) {
    return <NoLogs />;
  }

  const archivedIds = new Set(
    (habits.data ?? []).filter((habit) => habit.archivedAt !== null).map((habit) => habit.id),
  );
  const shown = (overview.data?.habits ?? []).filter(
    (habit) => showArchived || !archivedIds.has(habit.habitId),
  );

  return (
    <>
      <PageHeader
        title="Logs"
        description={
          overview.data ? dateRangeText(overview.data.from, overview.data.to) : undefined
        }
        actions={<RangeControl ranges={STATS_RANGES} value={range} onChange={setRange} />}
      />
      {overview.isPending || habits.isPending ? (
        <Skeleton className="h-96 rounded-3xl" aria-busy="true" aria-label="Loading logs" />
      ) : overview.isError ? (
        <EmptyState
          icon={TriangleAlert}
          title="Couldn't load your logs"
          action={
            <Button variant="outline" onClick={() => void overview.refetch()}>
              Try again
            </Button>
          }
        >
          Check your connection and try again.
        </EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState icon={List} title="No habits in this range">
          {overview.data.habits.length > 0
            ? 'The habits in this range are archived. Turn on “Show archived” to see them.'
            : 'Try a longer range.'}
        </EmptyState>
      ) : (
        <DayGrid habits={shown} from={overview.data.from} to={overview.data.to} today={today} />
      )}
      {archivedIds.size > 0 && (
        <div className="mt-6 flex items-center gap-2">
          <Switch id={switchId} checked={showArchived} onCheckedChange={setShowArchived} />
          <Label htmlFor={switchId}>Show archived</Label>
        </div>
      )}
    </>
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
