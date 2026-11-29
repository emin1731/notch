import { STATS_RANGES } from '@notch/shared';
import { List, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AddHabitDialog } from '@/features/habits/AddHabitDialog';
import { useHabits } from '@/features/habits/hooks';
import { useRangeParam, useStatsOverview } from '@/features/stats/hooks';
import { RangeControl } from '@/features/stats/StatParts';
import { dateRangeText } from '@/lib/stats-format';
import { useToday } from '@/lib/use-today';
import { DayGrid } from './DayGrid';

/** Every habit, day by day: what was done, partly done or missed. Shares the stats' data. */
export default function LogsPage() {
  const [range, setRange] = useRangeParam(STATS_RANGES, '30d');
  const overview = useStatsOverview(range);
  const habits = useHabits(true);
  const today = useToday();

  if (habits.data?.length === 0) {
    return <NoLogs />;
  }

  return (
    <>
      <PageHeader
        title="Logs"
        description={
          overview.data ? dateRangeText(overview.data.from, overview.data.to) : undefined
        }
        actions={<RangeControl ranges={STATS_RANGES} value={range} onChange={setRange} />}
      />
      {overview.isPending ? (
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
      ) : overview.data.habits.length === 0 ? (
        <EmptyState icon={List} title="No habits in this range">
          Try a longer range.
        </EmptyState>
      ) : (
        <DayGrid
          habits={overview.data.habits}
          from={overview.data.from}
          to={overview.data.to}
          today={today}
        />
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
