import type { NestExpressApplication } from '@nestjs/platform-express';
import type { CalendarDto, CoreDto, HabitStatsDto } from '@notch/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PasswordService } from '../src/auth/password.service.js';
import { DEMO_PASSWORD, DEMO_USERNAME, seedDemo } from '../src/cli/demo-seed.js';
import { createTestApp } from './create-test-app.js';
import { loginAs, resetDb } from './helpers/auth.js';
import { createHabit } from './helpers/structure.js';
import type { TestClient } from './helpers/test-client.js';

/**
 * The demo seed on Thursday 2026-11-19 (Berlin), as in stats.e2e-spec.ts: habits from Monday
 * 09-21, this week from Monday 11-16.
 */
describe('calendar (e2e)', () => {
  let app: NestExpressApplication;
  let client: TestClient;
  let habitIds: Record<string, string>;

  const calendar = async (from: string, to: string) => {
    const res = await client.get(`/calendar?from=${from}&to=${to}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body as CalendarDto;
  };
  const row = (data: CalendarDto, name: string) => data.habits.find((h) => h.name === name)!;
  const dates = (data: CalendarDto, name: string) => row(data, name).days.map((day) => day.date);

  beforeAll(async () => {
    app = await createTestApp({ now: '2026-11-19T09:00:00Z' });
    await resetDb(app);
    const passwordHash = await app.get(PasswordService).hash(DEMO_PASSWORD);
    ({ habitIds } = await seedDemo(app, {
      today: '2026-11-19',
      timezone: 'Europe/Berlin',
      passwordHash,
    }));
    client = await loginAs(app, DEMO_USERNAME, DEMO_PASSWORD);
  });

  afterAll(async () => {
    await app.close();
  });

  it('a week: every habit in order, its days up to today', async () => {
    const week = await calendar('2026-11-16', '2026-11-22');
    expect(week.habits.map((habit) => habit.name)).toEqual(Object.keys(habitIds));
    expect(row(week, 'Read')).toMatchObject({
      habitId: habitIds.Read,
      type: 'COUNT',
      unit: 'pages',
      scheduleType: 'DAILY',
      startDate: '2026-09-21',
      archived: false,
    });
    expect(dates(week, 'Read')).toEqual(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19']);
    // 10 of 25 pages on Wednesday; nothing yet today.
    expect(row(week, 'Read').days.slice(2)).toEqual([
      { date: '2026-11-18', value: 10, target: 25, hit: false, scheduled: true },
      { date: '2026-11-19', value: 0, target: 25, hit: false, scheduled: true },
    ]);
  });

  it('a month: each habit’s days are its own heatmap’s', async () => {
    const month = await calendar('2026-11-01', '2026-11-30');
    for (const habit of month.habits) {
      const stats = (await client.get(`/stats/habits/${habit.habitId}?range=30d`))
        .body as HabitStatsDto;
      expect(habit.days, habit.name).toEqual(
        stats.heatmap.filter((day) => day.date >= '2026-11-01'),
      );
    }
    // Read's target was 20 pages until the edit on 11-02.
    expect(
      row(month, 'Read')
        .days.slice(0, 2)
        .map((day) => day.target),
    ).toEqual([20, 25]);
  });

  it('a week across two months', async () => {
    expect(dates(await calendar('2026-10-26', '2026-11-01'), 'Cold shower')).toHaveLength(7);
  });

  it('a month still to come lists the habits, with no days yet', async () => {
    const december = await calendar('2026-12-01', '2026-12-31');
    expect(december.habits).toHaveLength(Object.keys(habitIds).length);
    expect(december.habits.every((habit) => habit.days.length === 0)).toBe(true);
  });

  it('nothing before the habits started', async () => {
    expect((await calendar('2026-08-01', '2026-08-31')).habits).toEqual([]);
  });

  it('brings the notes in the range, oldest first, one still to come included', async () => {
    expect((await calendar('2026-11-01', '2026-11-30')).notes).toEqual([
      { date: '2026-11-04', text: 'Family dinner' },
      { date: '2026-11-12', text: 'Project deadline' },
      { date: '2026-11-25', text: 'Travel day, early flight' },
    ]);
  });

  it('a habit started mid-range starts there', async () => {
    const [core] = (await client.get('/cores')).body as CoreDto[];
    const habit = await createHabit(client, core!.id, { name: 'Stretch', startDate: '2026-11-17' });
    const week = await calendar('2026-11-16', '2026-11-22');
    expect(dates(week, 'Stretch')).toEqual(['2026-11-17', '2026-11-18', '2026-11-19']);
    expect((await client.delete(`/habits/${habit.id}`)).status).toBe(204);
  });

  it('an archived habit is flagged and keeps its days', async () => {
    await client.post(`/habits/${habitIds.Run}/archive`);
    const week = await calendar('2026-11-16', '2026-11-22');
    expect(row(week, 'Run').archived).toBe(true);
    expect(dates(week, 'Run')).toEqual(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19']);
    await client.post(`/habits/${habitIds.Run}/unarchive`);
  });

  it('needs both ends, in order, at most 62 days apart', async () => {
    for (const query of [
      'from=2026-11-01',
      'from=2026-11-30&to=2026-11-01',
      'from=2026-10-01&to=2026-12-02',
      'from=2026-11-01&to=soon',
    ]) {
      const res = await client.get(`/calendar?${query}`);
      expect(res.status, query).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });
});
