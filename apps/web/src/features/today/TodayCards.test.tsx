import { addDays, monthOf, todayIn } from '@notch/shared';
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
import { mockTodayApi, todayHabit } from '@/test/today-api';

const today = todayIn(testUser.timezone, new Date());
const month = monthOf(today);

const noteField = () => screen.findByRole('textbox', { name: 'Note' });
const todoCard = () => screen.findByRole('region', { name: 'To do this month' });

describe('Today: the day’s note', () => {
  beforeEach(() => {
    signedIn();
    mockTodayApi([todayHabit({ name: 'Vitamins' })], { date: today });
  });

  it('shows the note and saves an edit on Enter, trimmed', async () => {
    const api = mockCalendarApi({ notes: [{ date: today, text: 'Dentist 10:00' }] });
    const user = userEvent.setup();
    renderApp('/today');

    const field = await noteField();
    await waitFor(() => expect(field).toHaveValue('Dentist 10:00'));
    await user.clear(field);
    await user.type(field, '  Dentist 11:00 {Enter}');
    await waitFor(() =>
      expect(api.writes).toEqual([{ method: 'PUT', date: today, text: 'Dentist 11:00' }]),
    );
    expect(field).toHaveValue('Dentist 11:00');
  });

  it('deletes the note when it is cleared, and saves nothing that didn’t change', async () => {
    const api = mockCalendarApi({ notes: [{ date: today, text: 'Dentist 10:00' }] });
    const user = userEvent.setup();
    renderApp('/today');

    const field = await noteField();
    await waitFor(() => expect(field).toHaveValue('Dentist 10:00'));
    await user.click(field);
    await user.tab();
    expect(api.writes).toEqual([]);

    await user.clear(field);
    await user.tab();
    await waitFor(() => expect(api.writes).toEqual([{ method: 'DELETE', date: today }]));
  });

  it('puts the saved note back on Escape', async () => {
    const api = mockCalendarApi({ notes: [{ date: today, text: 'Dentist 10:00' }] });
    const user = userEvent.setup();
    renderApp('/today');

    const field = await noteField();
    await waitFor(() => expect(field).toHaveValue('Dentist 10:00'));
    await user.type(field, ' and more{Escape}');
    expect(field).toHaveValue('Dentist 10:00');
    await user.tab();
    expect(api.writes).toEqual([]);
  });

  it('says so when it can’t save, and shows the saved note again', async () => {
    const api = mockCalendarApi({ notes: [{ date: today, text: 'Dentist 10:00' }] });
    api.state.failNotes = 1;
    const user = userEvent.setup();
    renderApp('/today');

    const field = await noteField();
    await waitFor(() => expect(field).toHaveValue('Dentist 10:00'));
    await user.type(field, '!{Enter}');
    expect(await screen.findByText(/Couldn't save the note/)).toBeInTheDocument();
    await waitFor(() => expect(field).toHaveValue('Dentist 10:00'));
  });

  it('is the note of the day shown, on a past day too', async () => {
    const yesterday = addDays(today, -1);
    mockTodayApi([todayHabit({ name: 'Vitamins' })], { date: yesterday });
    mockCalendarApi({
      notes: [
        { date: yesterday, text: 'Family dinner' },
        { date: today, text: 'Dentist 10:00' },
      ],
    });
    renderApp(`/today?date=${yesterday}`);
    await waitFor(async () => expect(await noteField()).toHaveValue('Family dinner'));
  });
});

describe('Today: the week card', () => {
  beforeEach(() => signedIn());

  it('refreshes after a habit is logged', async () => {
    mockTodayApi([todayHabit({ name: 'Vitamins' })], { date: today });
    const api = mockCalendarApi({
      habits: [calendarHabit({ name: 'Vitamins', days: [calendarDay(today)] })],
    });
    const user = userEvent.setup();
    renderApp('/today');

    await screen.findByRole('region', { name: 'This week, day by day' });
    const before = api.state.fetches;
    await user.click(await screen.findByRole('button', { name: 'Vitamins done' }));
    await waitFor(() => expect(api.state.fetches).toBeGreaterThan(before));
  });
});

describe('Today: this month’s to-dos', () => {
  beforeEach(() => {
    signedIn();
    mockTodayApi([todayHabit({ name: 'Vitamins' })], { date: today });
    mockCalendarApi();
  });

  it('lists the open items and links to the whole list on Logs', async () => {
    mockTodosApi([
      todo({ title: 'Book dentist', month, done: true }),
      todo({ title: 'Finish current book', month }),
      todo({ title: 'Back up laptop', month }),
    ]);
    renderApp('/today');

    const card = await todoCard();
    await within(card).findByRole('checkbox', { name: 'Finish current book' });
    expect(
      within(card)
        .getAllByRole('checkbox')
        .map((box) => box.closest('label')?.textContent),
    ).toEqual(['Finish current book', 'Back up laptop']);
    expect(within(card).getByRole('link', { name: /^All 3 items/ })).toHaveAttribute(
      'href',
      `/logs?month=${month}`,
    );
  });

  it('ticks an item at once; it stays, struck through, until the page is left', async () => {
    const book = todo({ title: 'Finish current book', month });
    const api = mockTodosApi([book]);
    const user = userEvent.setup();
    renderApp('/today');

    const box = await within(await todoCard()).findByRole('checkbox', {
      name: 'Finish current book',
    });
    await user.click(box);
    expect(box).toBeChecked();
    expect(screen.getByText('Finish current book')).toHaveClass('line-through');
    await waitFor(() => expect(api.patches).toEqual([{ id: book.id, body: { done: true } }]));
    expect(screen.getByText('Finish current book')).toBeInTheDocument();
  });

  it('unticks it again when the server says no', async () => {
    const api = mockTodosApi([todo({ title: 'Finish current book', month })]);
    api.state.failNext = 1;
    const user = userEvent.setup();
    renderApp('/today');

    const box = await within(await todoCard()).findByRole('checkbox', {
      name: 'Finish current book',
    });
    await user.click(box);
    expect(await screen.findByText(/Couldn't save that/)).toBeInTheDocument();
    await waitFor(() => expect(box).not.toBeChecked());
  });

  it('says when there is nothing, or nothing left, to do', async () => {
    const api = mockTodosApi();
    const { unmount } = renderApp('/today');
    const empty = await todoCard();
    expect(await within(empty).findByText('Nothing to do this month.')).toBeInTheDocument();
    expect(within(empty).getByRole('link', { name: /^Add one in Logs/ })).toBeInTheDocument();
    unmount();

    api.state.todos = [todo({ title: 'Book dentist', month, done: true })];
    renderApp('/today');
    expect(
      await within(await todoCard()).findByText('All done for this month.'),
    ).toBeInTheDocument();
  });
});
