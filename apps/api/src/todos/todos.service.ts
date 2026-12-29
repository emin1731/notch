import { Injectable } from '@nestjs/common';
import {
  type CreateTodoInput,
  fromDateString,
  LIMITS,
  type LocalMonth,
  monthOf,
  monthStart,
  type TodoDto,
  toDateString,
  type UpdateTodoInput,
} from '@notch/shared';
import { Clock } from '../clock/clock.js';
import { validationFailed } from '../common/errors/conflicts.js';
import { todoNotFound } from '../common/not-found.js';
import type { TodoItem } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const toTodoDto = (todo: TodoItem): TodoDto => ({
  id: todo.id,
  month: monthOf(toDateString(todo.month)),
  title: todo.title,
  done: todo.doneAt !== null,
  createdAt: todo.createdAt.toISOString(),
});

/** A short checklist per calendar month, in the order the items were added. */
@Injectable()
export class TodosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  async list(userId: string, month: LocalMonth): Promise<TodoDto[]> {
    const todos = await this.prisma.todoItem.findMany({
      where: { userId, month: fromDateString(monthStart(month)) },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return todos.map(toTodoDto);
  }

  /** Appended at the end; refused past `LIMITS.todosPerMonth`. */
  create(userId: string, input: CreateTodoInput): Promise<TodoDto> {
    const month = fromDateString(monthStart(input.month));
    return this.prisma.$transaction(async (tx) => {
      const { _count, _max } = await tx.todoItem.aggregate({
        where: { userId, month },
        _count: true,
        _max: { sortOrder: true },
      });
      if (_count >= LIMITS.todosPerMonth) {
        throw validationFailed([
          { path: 'title', message: `At most ${LIMITS.todosPerMonth} items a month` },
        ]);
      }
      const todo = await tx.todoItem.create({
        data: { userId, month, title: input.title, sortOrder: (_max.sortOrder ?? -1) + 1 },
      });
      return toTodoDto(todo);
    });
  }

  async update(userId: string, id: string, input: UpdateTodoInput): Promise<TodoDto> {
    const todo = await this.findOwned(userId, id);
    const updated = await this.prisma.todoItem.update({
      where: { id },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        // Ticking twice keeps the first time it was done.
        ...(input.done !== undefined && {
          doneAt: input.done ? (todo.doneAt ?? this.clock.now()) : null,
        }),
      },
    });
    return toTodoDto(updated);
  }

  async delete(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.todoItem.deleteMany({ where: { id, userId } });
    if (count === 0) {
      throw todoNotFound();
    }
  }

  private async findOwned(userId: string, id: string): Promise<TodoItem> {
    const todo = await this.prisma.todoItem.findFirst({ where: { id, userId } });
    if (!todo) {
      throw todoNotFound();
    }
    return todo;
  }
}
