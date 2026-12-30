import type { LocalDate } from '@notch/shared';
import { useState } from 'react';
import { useSaveNote } from './hooks';

/**
 * A day's note being edited: the text in the field, saved on `commit` when it changed (empty
 * deletes the note), put back on `revert`. Restarts whenever the saved note or the day changes.
 */
export function useNoteDraft(date: LocalDate, saved: string) {
  const save = useSaveNote();
  const key = `${date}:${saved}`;
  const [draft, setDraft] = useState({ for: key, text: saved });
  if (draft.for !== key) {
    setDraft({ for: key, text: saved });
  }
  return {
    text: draft.text,
    setText: (text: string) => setDraft({ for: key, text }),
    commit: () => {
      const text = draft.text.trim();
      if (text !== saved) {
        save.mutate({ date, text });
      }
    },
    revert: () => setDraft({ for: key, text: saved }),
  };
}
