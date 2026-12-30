import {
  addDays,
  addMonths,
  type CalendarHabit,
  type DayNoteDto,
  isoWeekday,
  monthDays,
  monthOf,
  todayIn,
  type TodoDto,
} from '@notch/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { signedIn, testUser } from '@/test/auth';
import {
  calendarDay,
  calendarHabit,
  mockCalendarApi,
  mockTodosApi,
  todo,
} from '@/test/planning-api';
import { renderApp } from '@/test/render';
import { fakeCore, fakeHabit, mockStructureApi } from '@/test/structure-api';
import { monthText, shortDate } from '@/lib/stats-format';

const today = todayIn(testUser.timezone, new Date());
const month = monthOf(today);
const FIRST_START = `${addMonths(month, -3)}-05`;

function setup({
  habits = [],
  notes = [],
  todos = [],
}: { habits?: CalendarHabit[]; notes?: DayNoteDto[]; todos?: TodoDto[] } = {}) {
  const core = fakeCore({ name: 'Mind' });
  mockStructureApi({
    cores: [core],
    habits: [fakeHabit({ coreId: core.id, name: 'Read', startDate: FIRST_START })],
  });
  return { calendar: mockCalendarApi({ habits, notes }), todos: mockTodosApi(todos) };
}

const grid = () =>
  screen.findByRole('table', { name: 'Each habit, day by day, with the day’s note' });
/** A day's row, found by its row header's day number. */
const rowOf = async (date: string) => {
  const header = within(await grid())
    .getAllByRole('rowheader')
    .find((cell) => cell.textContent?.replace(/\D/g, '') === String(Number(date.slice(8))));
  if (!header) {
    throw new Error(`No row for ${date}`);
  }
  return header.closest('tr')!;
};

const vitamins = (fields: Partial<CalendarHabit> = {}) =>
  calendarHabit({
    name: 'Vitamins',
    startDate: FIRST_START,
    days: [calendarDay(addDays(today, -8)), calendarDay(today)],
    ...fields,
  });

describe('logs: the month', () => {
  beforeEach(() => signedIn());

  it('has a row per day, the 1st first, today picked out and the days to come empty', async () => {
    setup({ habits: [vitamins()] });
    renderApp('/logs');

    const rows = within(await grid()).getAllByRole('row');
    expect(rows).toHaveLength(monthDays(month).length + 1);
    expect(within(rows[1]!).getByRole('rowheader')).toHaveTextContent(/1$/);
    expect(await rowOf(today)).toHaveAttribute('aria-current', 'date');
    expect(screen.getByText(monthText(month))).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('link', { name: 'Vitamins' })).toBeInTheDocument();

    // A rule under every Sunday but the last day.
    const sunday = monthDays(month).find((date) => isoWeekday(date) === 7)!;
    expect(within(await rowOf(sunday)).getByRole('rowheader')).toHaveClass('border-b');

    const last = monthDays(month).at(-1)!;
    if (last > today) {
      expect(
        within(await rowOf(last)).getByRole('img', { name: /: still to come$/ }),
      ).toBeInTheDocument();
    }
  });

  it('pages through the months in the URL, from the first habit’s month to next month', async () => {
    setup({ habits: [vitamins()] });
    const user = userEvent.setup();
    const { router } = renderApp('/logs');
    await grid();

    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(router.state.location.search).toBe(`?month=${addMonths(month, 1)}`);
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(router.state.location.search).toBe('');
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(router.state.location.search).toBe(`?month=${addMonths(month, -1)}`);
  });

  it('starts at the first habit’s month, and sends any other month back to this one', async () => {
    setup({ habits: [vitamins()] });
    const first = renderApp(`/logs?month=${monthOf(FIRST_START)}`);
    await grid();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    first.unmount();

    for (const param of ['2020-01', addMonths(month, 2), 'soon']) {
      const { router, unmount } = renderApp(`/logs?month=${param}`);
      await waitFor(() => expect(router.state.location.search).toBe(''));
      unmount();
    }
  });

  it('is in the navigation', async () => {
    setup();
    renderApp('/today');
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    expect(screen.getAllByRole('link', { name: 'Logs' })[0]).toHaveAttribute('href', '/logs');
  });
});

describe('logs: notes', () => {
  beforeEach(() => signedIn());

  it('shows each day’s note and edits one in place', async () => {
    const day = monthDays(month)[0]!;
    const { calendar } = setup({ habits: [vitamins()], notes: [{ date: day, text: 'Dentist' }] });
    const user = userEvent.setup();
    renderApp('/logs');

    await user.click(
      within(await rowOf(day)).getByRole('button', { name: `Note for ${shortDate(day)}: Dentist` }),
    );
    const field = screen.getByRole('textbox', { name: `Note for ${shortDate(day)}` });
    await user.clear(field);
    await user.type(field, 'Dentist 10:00{Enter}');
    await waitFor(() =>
      expect(calendar.writes).toEqual([{ method: 'PUT', date: day, text: 'Dentist 10:00' }]),
    );
    expect(
      within(await rowOf(day)).getByRole('button', { name: /: Dentist 10:00$/ }),
    ).toBeInTheDocument();
  });

  it('asks for today’s note; Escape leaves without saving', async () => {
    const { calendar } = setup({ habits: [vitamins()] });
    const user = userEvent.setup();
    renderApp('/logs');

    const add = within(await rowOf(today)).getByRole('button', {
      name: `Add a note for ${shortDate(today)}`,
    });
    expect(add).toHaveTextContent('Add a note…');
    await user.click(add);
    await user.type(
      screen.getByRole('textbox', { name: `Note for ${shortDate(today)}` }),
      'Hi{Escape}',
    );
    expect(calendar.writes).toEqual([]);
  });
});

describe('logs: changing a day', () => {
  beforeEach(() => signedIn());

  it('flips a yes/no habit in the last 7 days at once, and saves it', async () => {
    const habit = vitamins();
    const { calendar } = setup({ habits: [habit] });
    const user = userEvent.setup();
    renderApp('/logs');

    const cell = within(await rowOf(today)).getByRole('button', {
      name: /^Vitamins, .*: not yet$/,
    });
    await user.click(cell);
    await waitFor(() =>
      expect(calendar.logWrites).toEqual([{ habitId: habit.habitId, date: today, value: 1 }]),
    );
    await waitFor(async () =>
      expect(
        within(await rowOf(today)).getByRole('button', { name: /^Vitamins, .*: done$/ }),
      ).toHaveAttribute('aria-pressed', 'true'),
    );
  });

  it('sets a count from a small field', async () => {
    const read = calendarHabit({
      name: 'Read',
      type: 'COUNT',
      unit: 'pages',
      startDate: FIRST_START,
      days: [calendarDay(today, { target: 25 })],
    });
    const { calendar } = setup({ habits: [read] });
    const user = userEvent.setup();
    renderApp('/logs');

    await user.click(within(await rowOf(today)).getByRole('button', { name: /^Read, / }));
    const field = await screen.findByRole('spinbutton', {
      name: `Pages: Read, ${shortDate(today)}`,
    });
    await user.clear(field);
    await user.type(field, '12{Enter}');
    await waitFor(() =>
      expect(calendar.logWrites).toEqual([{ habitId: read.habitId, date: today, value: 12 }]),
    );
  });

  it('locks the days before the last 7, and every day of an archived habit', async () => {
    const old = addDays(today, -8);
    setup({ habits: [vitamins(), vitamins({ name: 'Old habit', archived: true })] });
    const user = userEvent.setup();
    renderApp(`/logs?month=${monthOf(old)}`);

    const row = await rowOf(old);
    expect(within(row).queryByRole('button', { name: /^Vitamins/ })).not.toBeInTheDocument();
    expect(within(row).getByRole('img', { name: /^Vitamins, / })).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Show archived' }));
    if (monthOf(old) === month) {
      expect(
        within(await rowOf(today)).queryByRole('button', { name: /^Old habit/ }),
      ).not.toBeInTheDocument();
    }
  });

  it('puts the mark back, with a toast, when the server says no', async () => {
    const { calendar } = setup({ habits: [vitamins()] });
    calendar.state.failLogs = 1;
    const user = userEvent.setup();
    renderApp('/logs');

    await user.click(within(await rowOf(today)).getByRole('button', { name: /^Vitamins, / }));
    expect(await screen.findByText(/Couldn't save that/)).toBeInTheDocument();
    await waitFor(async () =>
      expect(
        within(await rowOf(today)).getByRole('button', { name: /^Vitamins, / }),
      ).toHaveAttribute('aria-pressed', 'false'),
    );
  });
});

describe('logs: archived habits', () => {
  beforeEach(() => signedIn());

  it('hides archived habits until “Show archived” is on', async () => {
    setup({ habits: [vitamins(), vitamins({ name: 'Old habit', archived: true })] });
    const user = userEvent.setup();
    renderApp('/logs');

    const names = async () =>
      within(within(await grid()).getAllByRole('row')[0]!)
        .getAllByRole('link')
        .map((link) => link.textContent);
    expect(await names()).toEqual(['Vitamins']);
    await user.click(screen.getByRole('switch', { name: 'Show archived' }));
    expect(await names()).toEqual(['Vitamins', 'Old habit']);
  });

  it('has no switch when nothing is archived', async () => {
    setup({ habits: [vitamins()] });
    renderApp('/logs');
    await grid();
    expect(screen.queryByRole('switch', { name: 'Show archived' })).not.toBeInTheDocument();
  });
});

describe('logs: the month’s to-dos', () => {
  beforeEach(() => signedIn());

  const list = () => screen.findByRole('region', { name: /^To do in / });

  it('lists every item, the done ones struck through', async () => {
    setup({
      habits: [vitamins()],
      todos: [
        todo({ title: 'Book dentist', month, done: true }),
        todo({ title: 'Back up laptop', month }),
      ],
    });
    renderApp('/logs');
    const region = await list();
    expect(await within(region).findByText('Book dentist')).toHaveClass('line-through');
    expect(within(region).getByText('Back up laptop')).not.toHaveClass('line-through');
  });

  it('adds items one after another', async () => {
    const { todos } = setup({ habits: [vitamins()] });
    const user = userEvent.setup();
    renderApp('/logs');

    const region = await list();
    await user.click(await within(region).findByRole('button', { name: 'Add item' }));
    const field = within(region).getByRole('textbox', { name: 'New to-do' });
    await user.type(field, 'Book dentist{Enter}');
    expect(await within(region).findByText('Book dentist')).toBeInTheDocument();
    await waitFor(() => expect(field).toHaveValue(''));
    await user.type(field, 'Back up laptop{Enter}');
    expect(await within(region).findByText('Back up laptop')).toBeInTheDocument();
    expect(todos.state.todos.map((item) => item.title)).toEqual(['Book dentist', 'Back up laptop']);
  });

  it('says why an item can’t be added', async () => {
    const { todos } = setup({ habits: [vitamins()] });
    todos.state.limit = 0;
    const user = userEvent.setup();
    renderApp('/logs');

    const region = await list();
    await user.click(await within(region).findByRole('button', { name: 'Add item' }));
    await user.type(within(region).getByRole('textbox', { name: 'New to-do' }), 'One more{Enter}');
    expect(await within(region).findByRole('alert')).toHaveTextContent('At most 0 items a month');
  });

  it('renames and deletes an item from its menu', async () => {
    const book = todo({ title: 'Book dentist', month });
    const { todos } = setup({ habits: [vitamins()], todos: [book] });
    const user = userEvent.setup();
    renderApp('/logs');

    const region = await list();
    await user.click(await within(region).findByRole('button', { name: 'Book dentist actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
    const field = within(region).getByRole('textbox', { name: 'Rename Book dentist' });
    await user.clear(field);
    await user.type(field, 'Book the dentist{Enter}');
    await waitFor(() =>
      expect(todos.patches).toEqual([{ id: book.id, body: { title: 'Book the dentist' } }]),
    );

    await user.click(within(region).getByRole('button', { name: 'Book the dentist actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await waitFor(() =>
      expect(within(region).queryByText('Book the dentist')).not.toBeInTheDocument(),
    );
    expect(todos.deleted).toEqual([book.id]);
  });
});
