import { z } from 'zod';
import { localMonthSchema } from '../dates/month.js';

export const todoTitleSchema = z
  .string()
  .trim()
  .min(1, 'Write something')
  .max(120, 'Use at most 120 characters');

export const listTodosQuerySchema = z.object({ month: localMonthSchema });
export type ListTodosQuery = z.infer<typeof listTodosQuerySchema>;

export const createTodoSchema = z.object({ month: localMonthSchema, title: todoTitleSchema });
export type CreateTodoInput = z.infer<typeof createTodoSchema>;

/** Rename, tick or untick. The month never changes. */
export const updateTodoSchema = z
  .strictObject({ title: todoTitleSchema.optional(), done: z.boolean().optional() })
  .refine((value) => value.title !== undefined || value.done !== undefined, {
    message: 'Nothing to update',
  });
export type UpdateTodoInput = z.infer<typeof updateTodoSchema>;
