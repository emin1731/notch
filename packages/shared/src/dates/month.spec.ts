import { describe, expect, it } from 'vitest';
import {
  addMonths,
  isLocalMonth,
  localMonthSchema,
  monthDays,
  monthOf,
  monthRange,
  monthStart,
} from './month.js';

describe('month helpers', () => {
  it('accepts YYYY-MM only', () => {
    expect(isLocalMonth('2026-12')).toBe(true);
    expect(isLocalMonth('2026-13')).toBe(false);
    expect(isLocalMonth('2026-00')).toBe(false);
    expect(isLocalMonth('2026-1')).toBe(false);
    expect(isLocalMonth('2026-12-01')).toBe(false);
    expect(localMonthSchema.safeParse('December').success).toBe(false);
  });

  it('finds the month of a date and its first day', () => {
    expect(monthOf('2026-12-27')).toBe('2026-12');
    expect(monthStart('2026-12')).toBe('2026-12-01');
  });

  it('adds months across year ends, both ways', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-03', -14)).toBe('2025-01');
  });

  it('knows how long each month is, leap years included', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange('2026-11').to).toBe('2026-11-30');
    expect(monthRange('2027-02').to).toBe('2027-02-28');
    expect(monthRange('2028-02').to).toBe('2028-02-29');
  });

  it('lists every day of the month in order', () => {
    const days = monthDays('2027-02');
    expect(days).toHaveLength(28);
    expect(days[0]).toBe('2027-02-01');
    expect(days.at(-1)).toBe('2027-02-28');
  });
});
