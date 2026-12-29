import type { HabitDto } from '@notch/shared';
import { describe, expect, it } from 'vitest';
import {
  changedFields,
  defaultValues,
  editNote,
  habitFormResolver,
  type HabitFormValues,
  resetForSchedule,
  resetForType,
  toHabitInput,
  valuesFromHabit,
} from './habit-form';

const today = '2026-11-18';
const coreId = '00000000-0000-4000-8000-000000000001';
const base = (fields: Partial<HabitFormValues> = {}): HabitFormValues => ({
  ...defaultValues({ coreId, today }),
  name: 'Read',
  ...fields,
});
const resolve = (values: HabitFormValues, editing = false) =>
  habitFormResolver({ today, editing })(values, undefined, {
    fields: {},
    shouldUseNativeValidation: false,
  });
const errorsOf = async (values: HabitFormValues, editing = false) => {
  const { errors } = await resolve(values, editing);
  return Object.fromEntries(
    Object.entries(errors).map(([field, error]) => [field, error?.message]),
  );
};

const habit = (fields: Partial<HabitDto> = {}): HabitDto => ({
  id: '00000000-0000-4000-8000-0000000000aa',
  coreId,
  name: 'Run',
  type: 'DURATION',
  unit: null,
  targetValue: 1800,
  scheduleType: 'DAILY',
  daysOfWeek: [],
  timesPerWeek: null,
  intervalDays: 1,
  timeOfDay: 'MORNING',
  longestStreak: 0,
  startDate: '2026-11-01',
  sortOrder: 0,
  archivedAt: null,
  ...fields,
});

describe('habit form: conversion', () => {
  it('sends durations in seconds, and no target or unit for a toggle', () => {
    expect(toHabitInput(base({ type: 'DURATION', target: 30 }))).toMatchObject({
      targetValue: 1800,
      unit: null,
    });
    expect(toHabitInput(base({ unit: 'pages' }))).toMatchObject({
      targetValue: undefined,
      unit: null,
    });
  });

  it('only sends the interval, the days or the weekly count the schedule uses', () => {
    expect(
      toHabitInput(base({ intervalDays: 2, daysOfWeek: [1, 3], timesPerWeek: 4 })),
    ).toMatchObject({ intervalDays: 2, daysOfWeek: [], timesPerWeek: null });
    expect(
      toHabitInput(base({ scheduleType: 'SPECIFIC_DAYS', daysOfWeek: [1, 3], intervalDays: 2 })),
    ).toMatchObject({ intervalDays: null, daysOfWeek: [1, 3] });
  });

  it('round-trips a saved habit', () => {
    const saved = habit();
    const values = valuesFromHabit(saved);
    expect(values).toMatchObject({ target: 30, intervalDays: 1, timeOfDay: 'MORNING' });
    expect(changedFields(saved, values)).toEqual({});
  });
});

describe('habit form: validation uses the shared schema', () => {
  it('accepts a valid habit', async () => {
    expect(await errorsOf(base({ type: 'COUNT', target: 10, unit: 'pages' }))).toEqual({});
  });

  it.each<[string, Partial<HabitFormValues>, Record<string, string>]>([
    ['a missing name', { name: ' ' }, { name: 'Give it a name' }],
    ['a missing target', { type: 'COUNT', target: null }, { target: 'Set a target' }],
    ['a duration over 24 h', { type: 'DURATION', target: 1441 }, { target: 'At most 24 hours' }],
    ['a fraction', { type: 'COUNT', target: 1.5 }, { target: 'Use a whole number' }],
    [
      'no day picked',
      { scheduleType: 'SPECIFIC_DAYS', daysOfWeek: [] },
      { daysOfWeek: 'Pick at least one day' },
    ],
    [
      'a start date too far back',
      { startDate: '2026-11-11' },
      { startDate: 'Between 6 days ago and a year from now' },
    ],
  ])('%s', async (_name, fields, expected) => {
    expect(await errorsOf(base(fields))).toMatchObject(expected);
  });

  it('shows the cross-field problems together with the plain ones', async () => {
    expect(
      await errorsOf(base({ name: '', scheduleType: 'SPECIFIC_DAYS', daysOfWeek: [] })),
    ).toMatchObject({
      name: 'Give it a name',
      daysOfWeek: 'Pick at least one day',
    });
  });

  it('does not check an old start date when editing', async () => {
    expect(await errorsOf(base({ startDate: '2026-01-01' }), true)).toEqual({});
  });
});

describe('habit form: switching', () => {
  it('a toggle has no target or unit; count and duration get a default target', () => {
    const count = base({ type: 'COUNT', target: 12, unit: 'pages' });
    expect(resetForType(count, 'TOGGLE')).toEqual({ type: 'TOGGLE', target: null, unit: '' });
    expect(resetForType(count, 'DURATION')).toEqual({ type: 'DURATION', target: 10, unit: '' });
    expect(resetForType(base(), 'COUNT')).toMatchObject({ target: 1 });
    expect(resetForType(count, 'COUNT')).toEqual({});
  });

  it('a new schedule clears the days, the weekly count and the interval', () => {
    const weekly = base({ scheduleType: 'TIMES_PER_WEEK', timesPerWeek: 5 });
    expect(resetForSchedule(weekly, 'DAILY')).toEqual({
      scheduleType: 'DAILY',
      daysOfWeek: [],
      timesPerWeek: 3,
      intervalDays: 1,
    });
    expect(resetForSchedule(weekly, 'TIMES_PER_WEEK')).toEqual({});
  });
});

describe('habit form: editing', () => {
  it('sends only what changed', () => {
    const saved = habit({ scheduleType: 'SPECIFIC_DAYS', daysOfWeek: [1, 3] });
    const values = { ...valuesFromHabit(saved), name: 'Run outside', daysOfWeek: [3, 1, 5] };
    expect(changedFields(saved, values)).toEqual({ name: 'Run outside', daysOfWeek: [1, 3, 5] });
  });

  it('sends a changed interval, and only for a daily habit', () => {
    const saved = habit({ intervalDays: 2 });
    expect(changedFields(saved, { ...valuesFromHabit(saved), intervalDays: 3 })).toEqual({
      intervalDays: 3,
    });
    expect(changedFields(saved, valuesFromHabit(saved))).toEqual({});
    const weekly = habit({ scheduleType: 'SPECIFIC_DAYS', daysOfWeek: [1], intervalDays: null });
    expect(changedFields(weekly, { ...valuesFromHabit(weekly), intervalDays: 3 })).toEqual({});
  });

  it('notes that a new interval starts today, and nothing for other edits', () => {
    const saved = habit();
    const values = valuesFromHabit(saved);
    expect(editNote(saved, { ...values, name: 'Jog' })).toBeNull();
    expect(editNote(saved, { ...values, target: 45 })).toBeNull();
    expect(editNote(saved, { ...values, intervalDays: 2 })).toBe(
      'The new rhythm starts today. Past days keep the old one.',
    );
  });
});
