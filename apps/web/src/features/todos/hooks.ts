import type { LocalMonth, TodoDto } from '@notch/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/lib/forms';
import { queryKeys } from '@/lib/query-keys';
import { todosApi } from './api';

export function useTodos(month: LocalMonth) {
  return useQuery({ queryKey: queryKeys.todos.month(month), queryFn: () => todosApi.list(month) });
}

/** Ticks or unticks at once; puts it back, with a toast, if the server says no. */
export function useToggleTodo() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ todo, done }: { todo: TodoDto; done: boolean }) =>
      todosApi.update(todo.id, { done }),
    onMutate: async ({ todo, done }) => {
      const queryKey = queryKeys.todos.month(todo.month);
      await client.cancelQueries({ queryKey });
      client.setQueryData<TodoDto[]>(queryKey, (todos) =>
        todos?.map((item) => (item.id === todo.id ? { ...item, done } : item)),
      );
    },
    onError: (error, { todo }) => {
      toast.error(`Couldn't save that. ${apiErrorMessage(error)}`);
      return client.invalidateQueries({ queryKey: queryKeys.todos.month(todo.month) });
    },
  });
}

/** Adds to the end of the month's list. Errors (the monthly limit, say) are the caller's to show. */
export function useAddTodo() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { month: LocalMonth; title: string }) => todosApi.create(input),
    onSuccess: (todo) =>
      client.setQueryData<TodoDto[]>(queryKeys.todos.month(todo.month), (todos) => [
        ...(todos ?? []),
        todo,
      ]),
  });
}

export function useRenameTodo() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ todo, title }: { todo: TodoDto; title: string }) =>
      todosApi.update(todo.id, { title }),
    onSuccess: (updated) =>
      client.setQueryData<TodoDto[]>(queryKeys.todos.month(updated.month), (todos) =>
        todos?.map((item) => (item.id === updated.id ? updated : item)),
      ),
    onError: (error) => toast.error(`Couldn't rename it. ${apiErrorMessage(error)}`),
  });
}

/** Gone at once; back, with a toast, if the server says no. */
export function useDeleteTodo() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (todo: TodoDto) => todosApi.delete(todo.id),
    onMutate: async (todo) => {
      const queryKey = queryKeys.todos.month(todo.month);
      await client.cancelQueries({ queryKey });
      client.setQueryData<TodoDto[]>(queryKey, (todos) =>
        todos?.filter((item) => item.id !== todo.id),
      );
    },
    onError: (error, todo) => {
      toast.error(`Couldn't delete it. ${apiErrorMessage(error)}`);
      return client.invalidateQueries({ queryKey: queryKeys.todos.month(todo.month) });
    },
  });
}
