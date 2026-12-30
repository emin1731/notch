import type { HeatmapDay } from '@notch/shared';
import { describe, expect, it } from 'vitest';
import { type MarkContext, type MarkKind, markLabel, markOf } from './mark-model';

const today = '2026-12-27';
const yesterday = '2026-12-26';

const day = (fields: Partial<HeatmapDay>): HeatmapDay => ({
  date: yesterday,
  value: 0,
  target: 25,
  hit: false,
  scheduled: true,
  ...fields,
});

const daily: MarkContext = { weekly: false, today };
const weekly: MarkContext = { weekly: true, today };

describe('markOf', () => {
  it.each<[string, HeatmapDay | undefined, MarkKind]>([
    ['no day (not started, archived, or still to come)', undefined, 'blank'],
    ['not due, nothing logged', day({ scheduled: false }), 'blank'],
    ['not due, logged anyway', day({ scheduled: false, value: 10 }), 'bonus'],
    ['target hit', day({ value: 25, hit: true }), 'done'],
    ['some of the target', day({ value: 10 }), 'partly'],
    ['some of the target today', day({ date: today, value: 10 }), 'partly'],
    ['nothing logged on a past due day', day({}), 'missed'],
    ['nothing logged yet today', day({ date: today }), 'open'],
  ])('a daily or specific-days habit: %s', (_name, input, expected) => {
    expect(markOf(input, daily)).toBe(expected);
  });

  it.each<[string, HeatmapDay | undefined, MarkKind]>([
    ['an empty past day is blank, never missed', day({}), 'blank'],
    ['an empty today is blank too', day({ date: today }), 'blank'],
    ['a session done', day({ value: 3600, target: 3600, hit: true }), 'done'],
    ['part of a session', day({ date: today, value: 1800, target: 3600 }), 'partly'],
    ['no day', undefined, 'blank'],
  ])('a times-a-week habit: %s', (_name, input, expected) => {
    expect(markOf(input, weekly)).toBe(expected);
  });
});

describe('markLabel', () => {
  const context = { habit: { type: 'COUNT' as const, unit: 'pages' }, weekly: false, today };

  it('says the day in words', () => {
    expect(markLabel(day({ value: 10 }), yesterday, context)).toMatch(/: 10 pages of 25 pages$/);
  });

  it('tells a day to come from one the habit had no part in', () => {
    expect(markLabel(undefined, '2026-12-28', context)).toMatch(/: still to come$/);
    expect(markLabel(undefined, '2026-12-01', context)).toMatch(/: not tracked$/);
  });
});
