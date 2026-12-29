import { DateTime } from 'luxon';
import { z } from 'zod';
import type { LocalDate } from './local-date.js';
import { addDays } from './week.js';

/** A calendar month as "YYYY-MM": a Logs page, a to-do list. */
export type LocalMonth = string;

const PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isLocalMonth(value: string): boolean {
  return PATTERN.test(value);
}

export const localMonthSchema = z
  .string()
  .refine(isLocalMonth, { message: 'Expected a month as YYYY-MM' });

/** The month a date is in. */
export const monthOf = (date: LocalDate): LocalMonth => date.slice(0, 7);

/** The month's first day. */
export const monthStart = (month: LocalMonth): LocalDate => `${month}-01`;

export function addMonths(month: LocalMonth, months: number): LocalMonth {
  return DateTime.fromISO(monthStart(month), { zone: 'utc' }).plus({ months }).toFormat('yyyy-MM');
}

/** The month's first and last days. */
export function monthRange(month: LocalMonth): { from: LocalDate; to: LocalDate } {
  return { from: monthStart(month), to: addDays(monthStart(addMonths(month, 1)), -1) };
}

/** Every date of the month, the 1st first. */
export function monthDays(month: LocalMonth): LocalDate[] {
  const { from, to } = monthRange(month);
  const days: LocalDate[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    days.push(date);
  }
  return days;
}
