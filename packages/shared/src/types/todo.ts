import type { LocalMonth } from '../dates/month.js';

/** One item on a month's to-do list. */
export interface TodoDto {
  id: string;
  month: LocalMonth;
  title: string;
  done: boolean;
  createdAt: string;
}
