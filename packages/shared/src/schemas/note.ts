import { z } from 'zod';

export const NOTE_MAX_LENGTH = 200;

/** One line about a day. Clearing it is a DELETE, so the text is never empty. */
export const putNoteSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Write something, or delete the note')
    .max(NOTE_MAX_LENGTH, `Use at most ${NOTE_MAX_LENGTH} characters`),
});
export type PutNoteInput = z.infer<typeof putNoteSchema>;
