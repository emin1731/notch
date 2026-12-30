import type { CalendarDto, LocalDate } from '@notch/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/lib/forms';
import { logsApi } from '@/features/today/api';
import { invalidate, queryKeys } from '@/lib/query-keys';
import { calendarApi, notesApi } from './api';

export function useCalendar(from: LocalDate, to: LocalDate) {
  return useQuery({
    queryKey: queryKeys.calendar.range(from, to),
    queryFn: () => calendarApi.get(from, to),
  });
}

/** Sets the day's note in every cached range that has the day (empty text deletes it). */
function withNote(data: CalendarDto, date: LocalDate, text: string): CalendarDto {
  if (date < data.from || date > data.to) {
    return data;
  }
  const others = data.notes.filter((note) => note.date !== date);
  const notes = text ? [...others, { date, text }] : others;
  return { ...data, notes: notes.toSorted((a, b) => a.date.localeCompare(b.date)) };
}

/**
 * Saves a day's note at once in Today's week and the Logs month alike; an empty text deletes it.
 * If the server says no, the cache is refetched and a toast says why.
 */
export function useSaveNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ date, text }: { date: LocalDate; text: string }) => {
      if (text) {
        await notesApi.put(date, text);
      } else {
        await notesApi.delete(date);
      }
    },
    onMutate: async ({ date, text }) => {
      await client.cancelQueries({ queryKey: queryKeys.calendar.all });
      client.setQueriesData<CalendarDto>({ queryKey: queryKeys.calendar.all }, (data) =>
        data ? withNote(data, date, text) : data,
      );
    },
    onError: (error) => {
      toast.error(`Couldn't save the note. ${apiErrorMessage(error)}`);
      return client.invalidateQueries({ queryKey: queryKeys.calendar.all });
    },
  });
}

/** Sets one habit's value on one day in every cached range that has the day. */
function withValue(
  data: CalendarDto,
  habitId: string,
  date: LocalDate,
  value: number,
): CalendarDto {
  if (date < data.from || date > data.to) {
    return data;
  }
  return {
    ...data,
    habits: data.habits.map((habit) =>
      habit.habitId !== habitId
        ? habit
        : {
            ...habit,
            days: habit.days.map((day) =>
              day.date === date ? { ...day, value, hit: value > 0 && value >= day.target } : day,
            ),
          },
    ),
  };
}

/**
 * Changes a day's value from Logs: the mark moves at once, then the day is saved (0 deletes the
 * log) and everything that counts it refreshes. If the server says no, it goes back with a toast.
 */
export function useSetDay() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ habitId, date, value }: { habitId: string; date: LocalDate; value: number }) =>
      logsApi.set(habitId, date, value),
    onMutate: async ({ habitId, date, value }) => {
      await client.cancelQueries({ queryKey: queryKeys.calendar.all });
      client.setQueriesData<CalendarDto>({ queryKey: queryKeys.calendar.all }, (data) =>
        data ? withValue(data, habitId, date, value) : data,
      );
    },
    onError: (error) => {
      toast.error(`Couldn't save that. ${apiErrorMessage(error)}`);
    },
    onSettled: (_result, _error, { habitId, date }) =>
      invalidate.logWrite(client, { date, habitId }),
  });
}
