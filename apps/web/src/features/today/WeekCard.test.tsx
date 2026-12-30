import type { CalendarDto } from '@notch/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { calendarDay, calendarHabit } from '@/test/planning-api';
import { WeekCard } from './WeekCard';

// Sunday, the last day of the week of Mon, Dec 21.
const today = '2026-12-27';

const loaded = (data: CalendarDto) => ({ isPending: false, data }) as UseQueryResult<CalendarDto>;

function renderCard(habits: CalendarDto['habits'], date = today) {
  return render(
    <MemoryRouter>
      <WeekCard
        date={date}
        today={today}
        calendar={loaded({ from: '2026-12-21', to: '2026-12-27', habits, notes: [] })}
      />
    </MemoryRouter>,
  );
}

const marksOf = (name: string) =>
  within(screen.getByRole('row', { name: new RegExp(`^${name}`) }))
    .getAllByRole('img')
    .map((mark) => mark.getAttribute('data-mark'));

describe('week card', () => {
  it('shows every habit Monday to Sunday, each day as its mark', () => {
    renderCard([
      calendarHabit({
        name: 'Cold shower',
        days: [
          calendarDay('2026-12-21', { value: 1, hit: true }),
          calendarDay('2026-12-22'),
          calendarDay('2026-12-27', { value: 1, hit: true }),
        ],
      }),
      calendarHabit({
        name: 'Read',
        type: 'COUNT',
        unit: 'pages',
        days: [
          calendarDay('2026-12-26', { value: 10, target: 25 }),
          calendarDay('2026-12-27', { target: 25 }),
        ],
      }),
      calendarHabit({
        name: 'Gym',
        scheduleType: 'TIMES_PER_WEEK',
        days: [calendarDay('2026-12-21', { value: 1, hit: true }), calendarDay('2026-12-22')],
      }),
      calendarHabit({
        name: 'Journal',
        days: [calendarDay('2026-12-23', { scheduled: false, value: 1 })],
      }),
    ]);

    const card = screen.getByRole('region', { name: 'This week, day by day' });
    expect(within(card).getByRole('heading', { name: 'This week' })).toBeInTheDocument();
    expect(marksOf('Cold shower')).toEqual([
      'done',
      'missed',
      'blank',
      'blank',
      'blank',
      'blank',
      'done',
    ]);
    // Partly yesterday, still open today; before the 26th, not tracked.
    expect(marksOf('Read').slice(5)).toEqual(['partly', 'open']);
    // A weekly habit is never "missed".
    expect(marksOf('Gym').slice(0, 2)).toEqual(['done', 'blank']);
    expect(marksOf('Journal')[2]).toBe('bonus');
    expect(
      within(screen.getByRole('row', { name: /^Read/ })).getAllByRole('img')[5],
    ).toHaveAccessibleName(/: 10 pages of 25 pages$/);
  });

  it('links each habit to its page and the week to its month on Logs', () => {
    const read = calendarHabit({ name: 'Read' });
    renderCard([read]);
    expect(screen.getByRole('link', { name: 'Read' })).toHaveAttribute(
      'href',
      `/habits/${read.habitId}`,
    );
    expect(screen.getByRole('link', { name: /^Open December/ })).toHaveAttribute(
      'href',
      '/logs?month=2026-12',
    );
  });

  it('leaves out archived habits, and hides when nothing is left', () => {
    const { unmount } = renderCard([
      calendarHabit({ name: 'Read' }),
      calendarHabit({ name: 'Old habit', archived: true }),
    ]);
    expect(screen.queryByRole('row', { name: /^Old habit/ })).not.toBeInTheDocument();
    unmount();

    renderCard([calendarHabit({ name: 'Old habit', archived: true })]);
    expect(screen.queryByRole('region', { name: 'This week, day by day' })).not.toBeInTheDocument();
  });

  it('says a day before the habit started was not tracked', () => {
    renderCard(
      [calendarHabit({ name: 'Stretch', days: [calendarDay('2026-12-23')] })],
      '2026-12-23',
    );
    const [monday] = within(screen.getByRole('row', { name: /^Stretch/ })).getAllByRole('img');
    expect(monday).toHaveAccessibleName(/: not tracked$/);
  });
});
