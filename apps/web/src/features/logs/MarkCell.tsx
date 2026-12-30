import type { CalendarHabit, HeatmapDay, LocalDate } from '@notch/shared';
import { useState } from 'react';
import { LogInput } from '@/components/LogInput';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useSetDay } from '@/features/calendar/hooks';
import { Mark } from '@/features/calendar/Mark';
import { markLabel, markOf } from '@/features/calendar/mark-model';
import { shortDate } from '@/lib/stats-format';
import { isEditableDay } from './logs-model';

const cellButton =
  'mx-auto flex size-7 items-center justify-center rounded-md hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';

/**
 * One habit on one day. Inside the last 7 days it's a button: a yes/no habit flips, a count or a
 * duration opens a small field for the value. Older days, days to come and archived habits are
 * just the mark.
 */
export function MarkCell({
  habit,
  date,
  day,
  today,
}: {
  habit: CalendarHabit;
  date: LocalDate;
  day: HeatmapDay | undefined;
  today: LocalDate;
}) {
  const setDay = useSetDay();
  const [open, setOpen] = useState(false);
  const context = { habit, weekly: habit.scheduleType === 'TIMES_PER_WEEK', today };
  const kind = markOf(day, context);
  const label = `${habit.name}, ${markLabel(day, date, context)}`;
  const value = day?.value ?? 0;

  if (!isEditableDay(habit, date, today)) {
    return <Mark kind={kind} label={label} className="mx-auto flex" />;
  }

  if (habit.type === 'TOGGLE') {
    return (
      <button
        type="button"
        aria-label={label}
        aria-pressed={value > 0}
        className={cellButton}
        onClick={() => setDay.mutate({ habitId: habit.habitId, date, value: value > 0 ? 0 : 1 })}
      >
        <Mark kind={kind} />
      </button>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} className={cellButton}>
          <Mark kind={kind} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto gap-2 p-3">
        <p className="text-xs text-muted-foreground">
          {habit.name}, {shortDate(date)}
        </p>
        <LogInput
          habit={habit}
          value={value}
          label={`${habit.name}, ${shortDate(date)}`}
          disabled={false}
          autoFocus
          onSave={(next) => {
            setDay.mutate({ habitId: habit.habitId, date, value: next });
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
