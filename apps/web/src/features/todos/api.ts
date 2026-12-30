import type { CreateTodoInput, LocalMonth, TodoDto, UpdateTodoInput } from '@notch/shared';
import { api } from '@/lib/api-client';

export const todosApi = {
  list: (month: LocalMonth) => api.get<TodoDto[]>('/todos', { query: { month } }),
  create: (input: CreateTodoInput) => api.post<TodoDto>('/todos', input),
  update: (id: string, input: UpdateTodoInput) => api.patch<TodoDto>(`/todos/${id}`, input),
  delete: (id: string) => api.delete<void>(`/todos/${id}`),
};
