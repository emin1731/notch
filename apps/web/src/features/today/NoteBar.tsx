import { type LocalDate, NOTE_MAX_LENGTH } from '@notch/shared';
import { useId, useState } from 'react';
import { useSaveNote } from '@/features/calendar/hooks';
import { useIsMobile } from '@/lib/use-is-mobile';
import { cn } from '@/lib/utils';

/** Show how much room is left once the note gets this close to the limit. */
const COUNT_FROM = NOTE_MAX_LENGTH - 40;

/**
 * One line about the day, shown next to its date on Logs. Saves on Enter or on leaving the field;
 * Escape puts the saved note back. `note` is undefined while it's loading.
 */
export function NoteBar({ date, note }: { date: LocalDate; note: string | undefined }) {
  const inputId = useId();
  const save = useSaveNote();
  const mobile = useIsMobile();
  const saved = note ?? '';
  // Restart the field whenever the saved note (or the day) changes underneath it.
  const [draft, setDraft] = useState({ for: `${date}:${saved}`, text: saved });
  if (draft.for !== `${date}:${saved}`) {
    setDraft({ for: `${date}:${saved}`, text: saved });
  }

  const commit = () => {
    const text = draft.text.trim();
    if (text !== saved) {
      save.mutate({ date, text });
    }
  };
  const left = NOTE_MAX_LENGTH - draft.text.length;

  return (
    <div className="flex items-center gap-3 rounded-3xl bg-card px-5 py-3.5 focus-within:ring-3 focus-within:ring-ring/50">
      <label htmlFor={inputId} className="shrink-0 text-sm font-medium text-muted-foreground">
        Note
      </label>
      <input
        id={inputId}
        type="text"
        value={draft.text}
        maxLength={NOTE_MAX_LENGTH}
        disabled={note === undefined}
        placeholder={
          mobile
            ? 'Anything about today?'
            : 'Anything about today? It shows next to the date in Logs.'
        }
        onChange={(event) => setDraft({ ...draft, text: event.target.value })}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            setDraft({ ...draft, text: saved });
          }
        }}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
      />
      {draft.text.length >= COUNT_FROM && (
        <span
          aria-live="polite"
          className={cn(
            'shrink-0 text-xs text-muted-foreground tabular-nums',
            left <= 0 && 'text-destructive',
          )}
        >
          {left} left
        </span>
      )}
    </div>
  );
}
