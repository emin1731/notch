import { Controller, Delete, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import {
  type CreateTodoInput,
  createTodoSchema,
  type ListTodosQuery,
  listTodosQuerySchema,
  type TodoDto,
  type UpdateTodoInput,
  updateTodoSchema,
} from '@notch/shared';
import { CurrentUser } from '../auth/decorators.js';
import type { AuthUser } from '../auth/request-auth.js';
import { todoNotFound } from '../common/not-found.js';
import { IdParam } from '../common/pipes/id-param.js';
import { ZodBody, ZodQuery } from '../common/pipes/zod-validation.pipe.js';
import { TodosService } from './todos.service.js';

@Controller('todos')
export class TodosController {
  constructor(private readonly todos: TodosService) {}

  /** `month`: YYYY-MM. */
  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @ZodQuery(listTodosQuerySchema) query: ListTodosQuery,
  ): Promise<TodoDto[]> {
    return this.todos.list(user.id, query.month);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @ZodBody(createTodoSchema) body: CreateTodoInput,
  ): Promise<TodoDto> {
    return this.todos.create(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @IdParam('id', todoNotFound) id: string,
    @ZodBody(updateTodoSchema) body: UpdateTodoInput,
  ): Promise<TodoDto> {
    return this.todos.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: AuthUser,
    @IdParam('id', todoNotFound) id: string,
  ): Promise<void> {
    await this.todos.delete(user.id, id);
  }
}
