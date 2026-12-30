import { type LocalDate, NOTE_MAX_LENGTH } from '@notch/shared';
import { useState } from 'react';
import { useNoteDraft } from '@/features/calendar/use-note-draft';
import { shortDate } from '@/lib/stats-format';
import { cn } from '@/lib/utils';

/**
 * A day's note on Logs, cut to one line. A click (or Enter) edits it in place: Enter or leaving
 * saves, Escape puts it back. Any day can have one, past or to come; today invites one.
 */
export function NoteCell({
  date,
  today,
  text,
}: {
  date: LocalDate;
  today: LocalDate;
  text: string;
}) {
  const [editing, setEditing] = useState(false);
  const draft = useNoteDraft(date, text);

  if (editing) {
    return (
      <input
        type="text"
        autoFocus
        value={draft.text}
        maxLength={NOTE_MAX_LENGTH}
        aria-label={`Note for ${shortDate(date)}`}
        placeholder="Add a note…"
        onChange={(event) => draft.setText(event.target.value)}
        onBlur={() => {
          draft.commit();
          setEditing(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            draft.revert();
            setEditing(false);
          }
        }}
        className="h-7 w-full min-w-0 rounded-md bg-input px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label={
        text ? `Note for ${shortDate(date)}: ${text}` : `Add a note for ${shortDate(date)}`
      }
      title={text || undefined}
      className="group/note flex h-7 w-full min-w-0 items-center rounded-md px-2 text-left text-sm hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {text ? (
        <span className="truncate">{text}</span>
      ) : (
        <span
          className={cn(
            'truncate text-muted-foreground',
            // Today asks for a note; other days only when pointed at.
            date !== today &&
              'opacity-0 group-hover/note:opacity-100 group-focus-visible/note:opacity-100',
          )}
        >
          Add a note…
        </span>
      )}
    </button>
  );
}
