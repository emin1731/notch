import { describe, expect, it } from 'vitest';
import { CALENDAR_MAX_DAYS, calendarQuerySchema } from './calendar.js';
import { NOTE_MAX_LENGTH, putNoteSchema } from './note.js';
import { createTodoSchema, listTodosQuerySchema, updateTodoSchema } from './todo.js';

describe('calendarQuerySchema', () => {
  it('takes a week or a month', () => {
    expect(calendarQuerySchema.safeParse({ from: '2026-12-21', to: '2026-12-27' }).success).toBe(
      true,
    );
    expect(calendarQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31' }).success).toBe(
      true,
    );
  });

  it('needs both ends, in order, at most 62 days apart', () => {
    expect(calendarQuerySchema.safeParse({ from: '2026-12-01' }).success).toBe(false);
    expect(calendarQuerySchema.safeParse({ from: '2026-12-02', to: '2026-12-01' }).success).toBe(
      false,
    );
    expect(CALENDAR_MAX_DAYS).toBe(62);
    expect(calendarQuerySchema.safeParse({ from: '2026-11-01', to: '2027-01-01' }).success).toBe(
      true,
    );
    expect(calendarQuerySchema.safeParse({ from: '2026-11-01', to: '2027-01-02' }).success).toBe(
      false,
    );
  });

  it('refuses a date that isn’t one, without throwing', () => {
    expect(calendarQuerySchema.safeParse({ from: '2026-11-01', to: 'soon' }).success).toBe(false);
    expect(calendarQuerySchema.safeParse({ from: '2026-02-30', to: '2026-03-01' }).success).toBe(
      false,
    );
  });
});

describe('putNoteSchema', () => {
  it('trims the text and keeps it to one short line', () => {
    expect(putNoteSchema.parse({ text: '  Dentist 10:00 ' })).toEqual({ text: 'Dentist 10:00' });
    expect(putNoteSchema.safeParse({ text: '   ' }).success).toBe(false);
    expect(putNoteSchema.safeParse({ text: 'x'.repeat(NOTE_MAX_LENGTH) }).success).toBe(true);
    expect(putNoteSchema.safeParse({ text: 'x'.repeat(NOTE_MAX_LENGTH + 1) }).success).toBe(false);
  });
});

describe('to-do schemas', () => {
  it('a to-do belongs to a month and has a title', () => {
    expect(createTodoSchema.parse({ month: '2026-12', title: ' Back up laptop ' })).toEqual({
      month: '2026-12',
      title: 'Back up laptop',
    });
    expect(createTodoSchema.safeParse({ month: '2026-12-01', title: 'X' }).success).toBe(false);
    expect(createTodoSchema.safeParse({ month: '2026-12', title: '' }).success).toBe(false);
    expect(listTodosQuerySchema.safeParse({}).success).toBe(false);
  });

  it('an update renames or ticks, never moves months', () => {
    expect(updateTodoSchema.parse({ done: true })).toEqual({ done: true });
    expect(updateTodoSchema.safeParse({}).success).toBe(false);
    expect(updateTodoSchema.safeParse({ month: '2027-01' }).success).toBe(false);
  });
});
