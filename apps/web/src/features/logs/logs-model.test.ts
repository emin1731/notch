import { describe, expect, it } from 'vitest';
import { isEditableDay, monthBounds, monthParam } from './logs-model';

const today = '2026-12-27';

describe('logs model', () => {
  it('pages from the first habit’s month up to next month', () => {
    expect(monthBounds(['2026-11-05', '2026-09-21'], today)).toEqual({
      first: '2026-09',
      last: '2027-01',
    });
    // A habit starting later this year still lets this month show; none at all, only this month.
    expect(monthBounds(['2027-01-10'], today).first).toBe('2026-12');
    expect(monthBounds([], today)).toEqual({ first: '2026-12', last: '2027-01' });
  });

  it('reads ?month= only inside the bounds', () => {
    const bounds = { first: '2026-09', last: '2027-01' };
    expect(monthParam('2026-10', bounds)).toBe('2026-10');
    expect(monthParam('2027-01', bounds)).toBe('2027-01');
    expect(monthParam('2026-08', bounds)).toBeNull();
    expect(monthParam('2027-02', bounds)).toBeNull();
    expect(monthParam('2026-13', bounds)).toBeNull();
    expect(monthParam(null, bounds)).toBeNull();
  });

  it('lets the last 7 days change, not before the start nor on an archived habit', () => {
    const habit = { startDate: '2026-11-01', archived: false };
    expect(isEditableDay(habit, today, today)).toBe(true);
    expect(isEditableDay(habit, '2026-12-21', today)).toBe(true);
    expect(isEditableDay(habit, '2026-12-20', today)).toBe(false);
    expect(isEditableDay(habit, '2026-12-28', today)).toBe(false);
    expect(isEditableDay({ ...habit, startDate: '2026-12-25' }, '2026-12-24', today)).toBe(false);
    expect(isEditableDay({ ...habit, archived: true }, today, today)).toBe(false);
  });
});
