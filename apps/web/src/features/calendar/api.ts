import type { CalendarDto, DayNoteDto, LocalDate } from '@notch/shared';
import { api } from '@/lib/api-client';

export const calendarApi = {
  get: (from: LocalDate, to: LocalDate) =>
    api.get<CalendarDto>('/calendar', { query: { from, to } }),
};

export const notesApi = {
  put: (date: LocalDate, text: string) => api.put<DayNoteDto>(`/notes/${date}`, { text }),
  delete: (date: LocalDate) => api.delete<void>(`/notes/${date}`),
};
