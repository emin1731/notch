import { HttpStatus } from '@nestjs/common';
import { AppException } from './errors/app-exception.js';

export const coreNotFound = () =>
  new AppException('CORE_NOT_FOUND', HttpStatus.NOT_FOUND, 'Core not found');
export const habitNotFound = () =>
  new AppException('HABIT_NOT_FOUND', HttpStatus.NOT_FOUND, 'Habit not found');
export const todoNotFound = () =>
  new AppException('TODO_NOT_FOUND', HttpStatus.NOT_FOUND, 'To-do not found');
