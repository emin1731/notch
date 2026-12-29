import type { NestExpressApplication } from '@nestjs/platform-express';
import { LIMITS, type TodoDto } from '@notch/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './create-test-app.js';
import { PASSWORD, registerUser, resetDb } from './helpers/auth.js';
import type { TestClient } from './helpers/test-client.js';

describe('todos (e2e)', () => {
  let app: NestExpressApplication;
  let client: TestClient;

  const add = async (title: string, month = '2026-12') => {
    const res = await client.post('/todos', { month, title });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body as TodoDto;
  };
  const list = async (month = '2026-12') =>
    (await client.get(`/todos?month=${month}`)).body as TodoDto[];

  beforeAll(async () => {
    app = await createTestApp({ now: '2026-12-27T09:00:00Z' });
  });

  beforeEach(async () => {
    await resetDb(app);
    ({ client } = await registerUser(app));
  });

  afterAll(async () => {
    await app.close();
  });

  it('adds items to a month, in the order added', async () => {
    const first = await add('  Book dentist ');
    expect(first).toEqual({
      id: expect.any(String),
      month: '2026-12',
      title: 'Book dentist',
      done: false,
      createdAt: expect.any(String),
    });
    await add('Back up laptop');
    await add('Plan 2027 goals', '2027-01');
    expect((await list()).map((todo) => todo.title)).toEqual(['Book dentist', 'Back up laptop']);
    expect((await list('2027-01')).map((todo) => todo.title)).toEqual(['Plan 2027 goals']);
    expect(await list('2026-11')).toEqual([]);
  });

  it('ticks, unticks and renames; done items keep their place', async () => {
    const dentist = await add('Book dentist');
    await add('Back up laptop');
    const ticked = await client.patch(`/todos/${dentist.id}`, { done: true });
    expect(ticked.status).toBe(200);
    expect(ticked.body).toMatchObject({ title: 'Book dentist', done: true });
    expect((await list()).map((todo) => [todo.title, todo.done])).toEqual([
      ['Book dentist', true],
      ['Back up laptop', false],
    ]);

    // Ticking again keeps the first time it was done.
    const prisma = app.get(PrismaService);
    const doneAt = (await prisma.todoItem.findUniqueOrThrow({ where: { id: dentist.id } })).doneAt;
    await client.patch(`/todos/${dentist.id}`, { done: true });
    expect((await prisma.todoItem.findUniqueOrThrow({ where: { id: dentist.id } })).doneAt).toEqual(
      doneAt,
    );

    const renamed = await client.patch(`/todos/${dentist.id}`, {
      title: 'Book the dentist',
      done: false,
    });
    expect(renamed.body).toMatchObject({ title: 'Book the dentist', done: false });
  });

  it('deletes an item', async () => {
    const todo = await add('Book dentist');
    expect((await client.delete(`/todos/${todo.id}`)).status).toBe(204);
    expect(await list()).toEqual([]);
    const again = await client.delete(`/todos/${todo.id}`);
    expect(again.status).toBe(404);
    expect(again.body.code).toBe('TODO_NOT_FOUND');
  });

  it('validates the month, the title and the update', async () => {
    expect((await client.get('/todos')).status).toBe(400);
    expect((await client.get('/todos?month=2026-12-01')).status).toBe(400);
    expect((await client.post('/todos', { month: '2026-13', title: 'X' })).status).toBe(400);
    expect((await client.post('/todos', { month: '2026-12', title: ' ' })).status).toBe(400);
    expect((await client.post('/todos', { month: '2026-12', title: 'x'.repeat(121) })).status).toBe(
      400,
    );
    const todo = await add('Book dentist');
    expect((await client.patch(`/todos/${todo.id}`, {})).status).toBe(400);
    expect((await client.patch(`/todos/${todo.id}`, { month: '2027-01' })).status).toBe(400);
    expect((await client.patch('/todos/not-an-id', { done: true })).status).toBe(404);
  });

  it(`keeps a month to ${LIMITS.todosPerMonth} items`, async () => {
    const prisma = app.get(PrismaService);
    const userId = (await client.get('/auth/me')).body.id as string;
    await prisma.todoItem.createMany({
      data: Array.from({ length: LIMITS.todosPerMonth }, (_, sortOrder) => ({
        userId,
        month: new Date('2026-12-01T00:00:00Z'),
        title: `Item ${sortOrder}`,
        sortOrder,
      })),
    });
    const res = await client.post('/todos', { month: '2026-12', title: 'One too many' });
    expect(res.status).toBe(400);
    expect(res.body.details.issues[0].message).toBe(
      `At most ${LIMITS.todosPerMonth} items a month`,
    );
    // Another month is unaffected.
    await add('Fine', '2027-01');
  });

  it('goes with the account', async () => {
    await add('Book dentist');
    expect((await client.delete('/me', { password: PASSWORD })).status).toBe(204);
    expect(await app.get(PrismaService).todoItem.count()).toBe(0);
  });
});
