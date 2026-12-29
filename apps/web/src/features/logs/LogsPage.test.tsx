import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { signedIn } from '@/test/auth';
import { renderApp } from '@/test/render';
import { heatmapDays, mockStatsApi, statsOverview } from '@/test/stats-api';
import { fakeCore, fakeHabit, mockStructureApi } from '@/test/structure-api';

const mind = fakeCore({ name: 'Mind', color: 'violet', icon: 'brain' });
const journal = fakeHabit({ coreId: mind.id, name: 'Journal' });
const read = fakeHabit({ coreId: mind.id, name: 'Read' });

const overview = statsOverview({
  from: '2026-11-17',
  to: '2026-11-19',
  habits: [
    {
      habitId: journal.id,
      name: 'Journal',
      type: 'TOGGLE',
      unit: null,
      scheduleType: 'DAILY',
      days: heatmapDays('2026-11-19', 3, (_date, index) =>
        index === 1 ? {} : { value: 1, hit: true },
      ),
    },
    {
      habitId: read.id,
      name: 'Read',
      type: 'COUNT',
      unit: 'pages',
      scheduleType: 'SPECIFIC_DAYS',
      // Started on the 18th; not due on the 19th.
      days: [
        { date: '2026-11-18', value: 10, target: 20, hit: false, scheduled: true },
        { date: '2026-11-19', value: 0, target: 20, hit: false, scheduled: false },
      ],
    },
  ],
});

const grid = () => screen.findByRole('table', { name: 'Each habit, day by day' });

describe('logs page', () => {
  beforeEach(() => {
    signedIn();
    mockStructureApi({ cores: [mind], habits: [journal, read] });
  });

  it('shows each habit day by day, the newest day first', async () => {
    mockStatsApi({ overview });
    renderApp('/logs');

    const [head, ...rows] = within(await grid()).getAllByRole('row');
    expect(
      within(head!)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Day', 'Journal', 'Read']);
    expect(within(head!).getByRole('link', { name: 'Journal' })).toHaveAttribute(
      'href',
      `/habits/${journal.id}`,
    );
    expect(
      rows.map((row) => [
        within(row).getByRole('rowheader').textContent,
        ...within(row)
          .queryAllByRole('img')
          .map((cell) => cell.getAttribute('aria-label')),
      ]),
    ).toEqual([
      ['Thu, Nov 19', 'done', 'not scheduled'],
      ['Wed, Nov 18', 'not done', '10 pages of 20 pages'],
      ['Tue, Nov 17', 'done'],
    ]);
  });

  it('hides archived habits until “Show archived” is on', async () => {
    mockStructureApi({
      cores: [mind],
      habits: [journal, { ...read, archivedAt: '2026-11-18T09:00:00.000Z' }],
    });
    mockStatsApi({ overview });
    const user = userEvent.setup();
    renderApp('/logs');

    const names = async () =>
      within(within(await grid()).getAllByRole('row')[0]!)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent);
    expect(await names()).toEqual(['Day', 'Journal']);

    await user.click(screen.getByRole('switch', { name: 'Show archived' }));
    expect(await names()).toEqual(['Day', 'Journal', 'Read']);
  });

  it('has no switch when nothing is archived', async () => {
    mockStatsApi({ overview });
    renderApp('/logs');
    await grid();
    expect(screen.queryByRole('switch', { name: 'Show archived' })).not.toBeInTheDocument();
  });

  it('follows the range, keeping it in the URL', async () => {
    const api = mockStatsApi({ overview });
    const user = userEvent.setup();
    const { router } = renderApp('/logs');

    await grid();
    await user.click(screen.getByRole('radio', { name: '90 days' }));
    expect(router.state.location.search).toBe('?range=90d');
    await grid();
    expect(api.ranges).toEqual(['30d', '90d']);
  });

  it('is in the navigation', async () => {
    mockStatsApi({ overview });
    renderApp('/today');
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    expect(screen.getAllByRole('link', { name: 'Logs' })[0]).toHaveAttribute('href', '/logs');
  });
});
