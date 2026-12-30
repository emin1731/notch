import type {
  CalendarHabit,
  DayNoteDto,
  HeatmapDay,
  LocalDate,
  LocalMonth,
  TodoDto,
} from '@notch/shared';
import { http, HttpResponse } from 'msw';
import { API, apiError } from './auth';
import { server } from './server';
import { nextId } from './structure-api';

export function calendarHabit(
  fields: Partial<CalendarHabit> & Pick<CalendarHabit, 'name'>,
): CalendarHabit {
  return {
    habitId: nextId(),
    type: 'TOGGLE',
    unit: null,
    scheduleType: 'DAILY',
    startDate: '2026-11-01',
    archived: false,
    days: [],
    ...fields,
  };
}

/** A day of a calendar row: due, nothing logged, unless `fields` say otherwise. */
export function calendarDay(date: LocalDate, fields: Partial<HeatmapDay> = {}): HeatmapDay {
  return { date, value: 0, target: 1, hit: false, scheduled: true, ...fields };
}

export function todo(fields: Partial<TodoDto> & Pick<TodoDto, 'title'>): TodoDto {
  return {
    id: nextId(),
    month: '2026-12',
    done: false,
    createdAt: '2026-12-01T08:00:00.000Z',
    ...fields,
  };
}

/**
 * `/calendar` over these habits (each sent with only its days in the range) and in-memory notes,
 * written through `PUT` and `DELETE /notes/:date`; `PUT /habits/:id/logs/:date` writes into the
 * habits' days. `failNotes` and `failLogs` make the next write of that kind fail.
 */
export function mockCalendarApi({
  habits = [],
  notes = [],
}: { habits?: CalendarHabit[]; notes?: DayNoteDto[] } = {}) {
  const state = {
    habits: habits.map((habit) => ({ ...habit, days: habit.days.map((day) => ({ ...day })) })),
    notes: [...notes],
    failNotes: 0,
    failLogs: 0,
    fetches: 0,
  };
  const writes: { method: string; date: string; text?: string }[] = [];
  const logWrites: { habitId: string; date: string; value: number }[] = [];
  const fail = () => {
    if (state.failNotes > 0) {
      state.failNotes -= 1;
      return apiError(500, 'INTERNAL', 'Something went wrong');
    }
    return null;
  };
  server.use(
    http.get(`${API}/calendar`, ({ request }) => {
      state.fetches += 1;
      const params = new URL(request.url).searchParams;
      const from = params.get('from')!;
      const to = params.get('to')!;
      const inRange = (date: string) => date >= from && date <= to;
      return HttpResponse.json({
        from,
        to,
        habits: state.habits.map((habit) => ({
          ...habit,
          days: habit.days.filter((day) => inRange(day.date)),
        })),
        notes: state.notes
          .filter((note) => inRange(note.date))
          .toSorted((a, b) => a.date.localeCompare(b.date)),
      });
    }),
    http.put(`${API}/notes/:date`, async ({ params, request }) => {
      const date = params.date as string;
      const { text } = (await request.json()) as { text: string };
      writes.push({ method: 'PUT', date, text });
      const failure = fail();
      if (failure) return failure;
      state.notes = [...state.notes.filter((note) => note.date !== date), { date, text }];
      return HttpResponse.json({ date, text });
    }),
    http.delete(`${API}/notes/:date`, ({ params }) => {
      const date = params.date as string;
      writes.push({ method: 'DELETE', date });
      const failure = fail();
      if (failure) return failure;
      state.notes = state.notes.filter((note) => note.date !== date);
      return new HttpResponse(null, { status: 204 });
    }),
    http.put(`${API}/habits/:id/logs/:date`, async ({ params, request }) => {
      const habitId = params.id as string;
      const date = params.date as string;
      const { value } = (await request.json()) as { value: number };
      logWrites.push({ habitId, date, value });
      if (state.failLogs > 0) {
        state.failLogs -= 1;
        return apiError(500, 'INTERNAL', 'Something went wrong');
      }
      const habit = state.habits.find((entry) => entry.habitId === habitId);
      const day = habit?.days.find((entry) => entry.date === date);
      if (day) {
        Object.assign(day, { value, hit: value > 0 && value >= day.target });
      }
      return HttpResponse.json({
        log: value > 0 ? { date, value, targetSnapshot: day?.target ?? 1 } : null,
        habitProgress: 0,
        currentStreak: 0,
        longestStreak: 0,
      });
    }),
  );
  return { state, writes, logWrites };
}

/**
 * `/todos` over in-memory items: list, `POST`, `PATCH` and `DELETE /todos/:id`. `failNext` fails
 * the next write; `limit` refuses an add like the API's monthly cap.
 */
export function mockTodosApi(initial: TodoDto[] = []) {
  const state = { todos: [...initial], failNext: 0, limit: Infinity };
  const patches: { id: string; body: unknown }[] = [];
  const deleted: string[] = [];
  server.use(
    http.get(`${API}/todos`, ({ request }) => {
      const month = new URL(request.url).searchParams.get('month') as LocalMonth;
      return HttpResponse.json(state.todos.filter((item) => item.month === month));
    }),
    http.patch(`${API}/todos/:id`, async ({ params, request }) => {
      const body = (await request.json()) as Partial<TodoDto>;
      patches.push({ id: params.id as string, body });
      if (state.failNext > 0) {
        state.failNext -= 1;
        return apiError(500, 'INTERNAL', 'Something went wrong');
      }
      const item = state.todos.find((entry) => entry.id === params.id);
      if (!item) return apiError(404, 'TODO_NOT_FOUND');
      Object.assign(item, body);
      return HttpResponse.json(item);
    }),
    http.post(`${API}/todos`, async ({ request }) => {
      const body = (await request.json()) as { month: LocalMonth; title: string };
      if (state.todos.filter((item) => item.month === body.month).length >= state.limit) {
        return apiError(400, 'VALIDATION_FAILED', 'Request validation failed', {
          issues: [{ path: 'title', message: `At most ${state.limit} items a month` }],
        });
      }
      const item = todo({ month: body.month, title: body.title.trim() });
      state.todos.push(item);
      return HttpResponse.json(item, { status: 201 });
    }),
    http.delete(`${API}/todos/:id`, ({ params }) => {
      deleted.push(params.id as string);
      if (state.failNext > 0) {
        state.failNext -= 1;
        return apiError(500, 'INTERNAL', 'Something went wrong');
      }
      state.todos = state.todos.filter((item) => item.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { state, patches, deleted };
}
