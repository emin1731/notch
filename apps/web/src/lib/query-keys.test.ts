import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { invalidate, queryKeys } from './query-keys';

/** A client holding one cached overview and one habit's stats, both fresh. */
function withCachedStats() {
  const client = new QueryClient();
  client.setQueryData(queryKeys.stats.overview('30d'), {});
  client.setQueryData(queryKeys.stats.habit('habit-1', '90d'), {});
  const stale = (key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated;
  return { client, stale };
}

describe('invalidation', () => {
  // Stats name habits and cores and count their targets: any change to them shows there.
  it.each([
    [
      'logWrite',
      (client: QueryClient) =>
        invalidate.logWrite(client, { date: '2026-11-19', habitId: 'habit-1' }),
    ],
    [
      'habitChange',
      (client: QueryClient) => invalidate.habitChange(client, { habitId: 'habit-1' }),
    ],
    ['coreChange', (client: QueryClient) => invalidate.coreChange(client)],
    ['coreArchive', (client: QueryClient) => invalidate.coreArchive(client)],
    ['habitOrder', (client: QueryClient) => invalidate.habitOrder(client)],
  ])('%s makes every cached stat stale', async (_name, run) => {
    const { client, stale } = withCachedStats();
    await run(client);
    expect(stale(queryKeys.stats.overview('30d'))).toBe(true);
    expect(stale(queryKeys.stats.habit('habit-1', '90d'))).toBe(true);
  });

  it.each([
    ['logWrite', (client: QueryClient) => invalidate.logWrite(client, { date: 'd', habitId: 'h' })],
    ['habitChange', (client: QueryClient) => invalidate.habitChange(client)],
    ['habitOrder', (client: QueryClient) => invalidate.habitOrder(client)],
    ['coreArchive', (client: QueryClient) => invalidate.coreArchive(client)],
  ])('%s refreshes the calendar: Today’s week and the Logs month', async (_name, run) => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.calendar.range('2026-12-21', '2026-12-27'), {});
    await run(client);
    expect(
      client.getQueryState(queryKeys.calendar.range('2026-12-21', '2026-12-27'))?.isInvalidated,
    ).toBe(true);
  });

  it('refreshes Today with a new habit order, as the lists', async () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.today.date('2026-11-19'), {});
    await invalidate.habitOrder(client);
    expect(client.getQueryState(queryKeys.today.date('2026-11-19'))?.isInvalidated).toBe(true);
  });
});
