import type { NestExpressApplication } from '@nestjs/platform-express';
import type { CalendarDto } from '@notch/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './create-test-app.js';
import { PASSWORD, registerUser, resetDb } from './helpers/auth.js';
import type { TestClient } from './helpers/test-client.js';

describe('notes (e2e)', () => {
  let app: NestExpressApplication;
  let client: TestClient;

  const notesIn = async (from: string, to: string) =>
    ((await client.get(`/calendar?from=${from}&to=${to}`)).body as CalendarDto).notes;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(app);
    ({ client } = await registerUser(app));
  });

  afterAll(async () => {
    await app.close();
  });

  it('writes, rewrites and deletes a day’s note, trimmed', async () => {
    const res = await client.put('/notes/2026-12-03', { text: '  Dentist 10:00 ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ date: '2026-12-03', text: 'Dentist 10:00' });

    await client.put('/notes/2026-12-03', { text: 'Dentist 11:00' });
    expect(await notesIn('2026-12-01', '2026-12-31')).toEqual([
      { date: '2026-12-03', text: 'Dentist 11:00' },
    ]);

    expect((await client.delete('/notes/2026-12-03')).status).toBe(204);
    expect(await notesIn('2026-12-01', '2026-12-31')).toEqual([]);
    // Deleting a note that isn't there is fine.
    expect((await client.delete('/notes/2026-12-03')).status).toBe(204);
  });

  it('takes any date, far back or still to come', async () => {
    expect((await client.put('/notes/2020-02-29', { text: 'Leap day' })).status).toBe(200);
    expect((await client.put('/notes/2099-12-31', { text: 'New Year’s Eve' })).status).toBe(200);
  });

  it('refuses an empty or long note, and a date that isn’t one', async () => {
    const empty = await client.put('/notes/2026-12-03', { text: '   ' });
    expect(empty.status).toBe(400);
    expect(empty.body.code).toBe('VALIDATION_FAILED');
    expect((await client.put('/notes/2026-12-03', { text: 'x'.repeat(201) })).status).toBe(400);
    expect((await client.put('/notes/2026-02-30', { text: 'Nope' })).status).toBe(400);
    expect((await client.put('/notes/tomorrow', { text: 'Nope' })).status).toBe(400);
  });

  it('keeps two users’ notes on the same day apart', async () => {
    await client.put('/notes/2026-12-03', { text: 'Alice’s' });
    const { client: bob } = await registerUser(app, 'bob');
    await bob.put('/notes/2026-12-03', { text: 'Bob’s' });
    await bob.delete('/notes/2026-12-03');
    expect(await notesIn('2026-12-03', '2026-12-03')).toEqual([
      { date: '2026-12-03', text: 'Alice’s' },
    ]);
  });

  it('goes with the account', async () => {
    await client.put('/notes/2026-12-03', { text: 'Gone soon' });
    expect((await client.delete('/me', { password: PASSWORD })).status).toBe(204);
    expect(await app.get(PrismaService).dayNote.count()).toBe(0);
  });
});
