import { maxLogValue } from '@notch/shared';
import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { HabitUnits } from '@/lib/stats-format';

/** The value in the habit's terms: a checkbox, a count, or minutes. Saves on Enter or leaving. */
export function LogInput({
  habit,
  value,
  label,
  disabled,
  autoFocus,
  onSave,
}: {
  habit: HabitUnits;
  value: number;
  label: string;
  disabled: boolean;
  /** In a popover: the field takes the focus as it opens. */
  autoFocus?: boolean;
  onSave: (value: number) => void;
}) {
  const minutes = habit.type === 'DURATION';
  const shown = minutes ? Math.round(value / 60) : value;
  const max = minutes ? Math.floor(maxLogValue('DURATION') / 60) : maxLogValue(habit.type);
  // Restart the field whenever the saved value changes underneath it.
  const [draft, setDraft] = useState({ for: value, text: String(shown) });
  if (draft.for !== value) {
    setDraft({ for: value, text: String(shown) });
  }

  if (habit.type === 'TOGGLE') {
    return (
      <Checkbox
        checked={value > 0}
        disabled={disabled}
        aria-label={`Done: ${label}`}
        onCheckedChange={(checked) => onSave(checked === true ? 1 : 0)}
        className="size-5"
      />
    );
  }

  const commit = () => {
    const parsed = Number(draft.text);
    if (draft.text.trim() === '' || !Number.isInteger(parsed) || parsed < 0 || parsed > max) {
      setDraft({ for: value, text: String(shown) });
      return;
    }
    if (parsed !== shown) {
      onSave(minutes ? parsed * 60 : parsed);
    }
  };

  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <Input
        autoFocus={autoFocus}
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        value={draft.text}
        disabled={disabled}
        aria-label={`${minutes ? 'Minutes' : habit.unit ? `${habit.unit[0]!.toUpperCase()}${habit.unit.slice(1)}` : 'Count'}: ${label}`}
        onChange={(event) => setDraft({ for: value, text: event.target.value })}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          }
        }}
        className="h-9 w-20 text-right tabular-nums"
      />
      <span className="w-12 text-xs text-muted-foreground">
        {minutes ? 'min' : (habit.unit ?? '')}
      </span>
    </span>
  );
}
