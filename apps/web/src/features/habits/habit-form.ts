import {
  addDays,
  createHabitSchema,
  type HabitDto,
  type HabitShape,
  habitShapeIssues,
  type HabitType,
  LIMITS,
  type LocalDate,
  type ScheduleType,
  type TimeOfDay,
  type UpdateHabitInput,
} from '@notch/shared';
import type { FieldErrors, Resolver } from 'react-hook-form';
import type { z } from 'zod';
import { formatMinutes } from '@/lib/habit-format';

/**
 * The habit form's values, in the units people think in: minutes for durations, times a week for
 * a frequency, days between for a daily habit. `toHabitInput` converts them to the API's (seconds).
 */
export interface HabitFormValues {
  name: string;
  coreId: string;
  type: HabitType;
  unit: string;
  /** Count units, or minutes for a duration. Unused for a toggle. */
  target: number | null;
  scheduleType: ScheduleType;
  daysOfWeek: number[];
  timesPerWeek: number;
  /** A daily habit's "every N days" (1 = every day). */
  intervalDays: number;
  timeOfDay: TimeOfDay;
  startDate: LocalDate;
}

export type HabitFormField = keyof HabitFormValues;

const DEFAULT_TARGET = { COUNT: 1, DURATION: 10 } as const;
const DEFAULT_TIMES_PER_WEEK = 3;
const MINUTE = 60;

export function defaultValues({
  coreId = '',
  today,
}: {
  coreId?: string;
  today: LocalDate;
}): HabitFormValues {
  return {
    name: '',
    coreId,
    type: 'TOGGLE',
    unit: '',
    target: null,
    scheduleType: 'DAILY',
    daysOfWeek: [],
    timesPerWeek: DEFAULT_TIMES_PER_WEEK,
    intervalDays: 1,
    timeOfDay: 'ANYTIME',
    startDate: today,
  };
}

/** Seconds per form unit for the target: 60 for durations. */
const targetFactor = (type: HabitType) => (type === 'DURATION' ? MINUTE : 1);

const times = (value: number | null, factor: number) => (value === null ? null : value * factor);

export function valuesFromHabit(habit: HabitDto): HabitFormValues {
  const target = targetFactor(habit.type);
  return {
    name: habit.name,
    coreId: habit.coreId,
    type: habit.type,
    unit: habit.unit ?? '',
    target: habit.type === 'TOGGLE' ? null : habit.targetValue / target,
    scheduleType: habit.scheduleType,
    daysOfWeek: habit.daysOfWeek,
    timesPerWeek: habit.timesPerWeek ?? DEFAULT_TIMES_PER_WEEK,
    intervalDays: habit.intervalDays ?? 1,
    timeOfDay: habit.timeOfDay,
    startDate: habit.startDate,
  };
}

/** The create payload in API units, before the shared schema parses it. */
export function toHabitInput(values: HabitFormValues): z.input<typeof createHabitSchema> {
  const target = targetFactor(values.type);
  return {
    coreId: values.coreId,
    name: values.name,
    type: values.type,
    unit: values.type === 'COUNT' ? values.unit.trim() || null : null,
    targetValue: values.type === 'TOGGLE' ? undefined : (times(values.target, target) ?? undefined),
    scheduleType: values.scheduleType,
    daysOfWeek: values.scheduleType === 'SPECIFIC_DAYS' ? values.daysOfWeek : [],
    timesPerWeek: values.scheduleType === 'TIMES_PER_WEEK' ? values.timesPerWeek : null,
    intervalDays: values.scheduleType === 'DAILY' ? values.intervalDays : null,
    timeOfDay: values.timeOfDay,
    startDate: values.startDate,
  };
}

/** The fields the cross-field rules look at, from a (possibly partial) input. */
function shapeOf(input: z.input<typeof createHabitSchema>): HabitShape {
  return {
    type: input.type,
    unit: input.unit ?? null,
    targetValue: input.targetValue ?? 1,
    scheduleType: input.scheduleType,
    daysOfWeek: input.daysOfWeek ?? [],
    timesPerWeek: input.timesPerWeek ?? null,
    intervalDays: input.intervalDays ?? (input.scheduleType === 'DAILY' ? 1 : null),
  };
}

/** Where each API field shows its error on the form. */
const FIELD_BY_PATH: Record<string, HabitFormField> = {
  targetValue: 'target',
  unit: 'unit',
  name: 'name',
  coreId: 'coreId',
  type: 'type',
  scheduleType: 'scheduleType',
  daysOfWeek: 'daysOfWeek',
  timesPerWeek: 'timesPerWeek',
  intervalDays: 'intervalDays',
  timeOfDay: 'timeOfDay',
  startDate: 'startDate',
};

export const formFieldForPath = (path: string): HabitFormField | undefined =>
  FIELD_BY_PATH[path.split('.')[0] ?? ''];

const START_AHEAD_DAYS = 365;

export function startDateRange(today: LocalDate) {
  return {
    min: addDays(today, -LIMITS.backfillDays),
    max: addDays(today, START_AHEAD_DAYS),
  };
}

/**
 * Validates with the shared `createHabitSchema` (the API's own rules) on the converted values, and
 * puts each issue on the field it belongs to. Edits are checked the same way: the API re-checks
 * the merged habit.
 */
export function habitFormResolver({
  today,
  editing,
}: {
  today: LocalDate;
  editing: boolean;
}): Resolver<HabitFormValues> {
  return async (values) => {
    const errors: FieldErrors<HabitFormValues> = {};
    const add = (field: HabitFormField, message: string) => {
      errors[field] ??= { type: 'validate', message };
    };

    if (values.target !== null && !Number.isInteger(values.target)) {
      add('target', 'Use a whole number');
    }
    if (!editing) {
      const { min, max } = startDateRange(today);
      if (values.startDate < min || values.startDate > max) {
        add('startDate', `Between ${LIMITS.backfillDays} days ago and a year from now`);
      }
    }

    const input = toHabitInput(values);
    const result = createHabitSchema.safeParse(input);
    if (!result.success) {
      for (const issue of result.error.issues) {
        add(formFieldForPath(issue.path.join('.')) ?? 'name', issue.message);
      }
      // zod skips the cross-field rules while a plain field (say, the name) is invalid; check
      // them too, so every problem shows at once.
      for (const issue of habitShapeIssues(shapeOf(input))) {
        const field = formFieldForPath(issue.path);
        if (field) {
          add(field, issue.message);
        }
      }
    }

    return Object.keys(errors).length > 0 ? { values: {}, errors } : { values, errors: {} };
  };
}

/** What switching the type does to the other fields (creating only: the type is fixed after). */
export function resetForType(values: HabitFormValues, type: HabitType): Partial<HabitFormValues> {
  if (type === values.type) {
    return {};
  }
  return {
    type,
    target: type === 'TOGGLE' ? null : DEFAULT_TARGET[type],
    unit: '',
  };
}

/** What switching the schedule does to the other fields (creating only). */
export function resetForSchedule(
  values: HabitFormValues,
  scheduleType: ScheduleType,
): Partial<HabitFormValues> {
  if (scheduleType === values.scheduleType) {
    return {};
  }
  return {
    scheduleType,
    daysOfWeek: [],
    timesPerWeek: DEFAULT_TIMES_PER_WEEK,
    intervalDays: 1,
  };
}

const sameDays = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((day, index) => day === b[index]);

/**
 * The PATCH body for an edit: only what changed, so an untouched target never records a change.
 * Type, schedule type and start date never change. `null` if the values don't parse.
 */
export function changedFields(habit: HabitDto, values: HabitFormValues): UpdateHabitInput | null {
  const parsed = createHabitSchema.safeParse(toHabitInput(values));
  if (!parsed.success) {
    return null;
  }
  const next = parsed.data;
  const changes: UpdateHabitInput = {};
  if (next.coreId !== habit.coreId) changes.coreId = next.coreId;
  if (next.name !== habit.name) changes.name = next.name;
  if (next.unit !== habit.unit) changes.unit = next.unit;
  if (next.targetValue !== habit.targetValue) changes.targetValue = next.targetValue;
  if (habit.scheduleType === 'SPECIFIC_DAYS' && !sameDays(next.daysOfWeek, habit.daysOfWeek)) {
    changes.daysOfWeek = next.daysOfWeek;
  }
  if (
    habit.scheduleType === 'TIMES_PER_WEEK' &&
    next.timesPerWeek !== null &&
    next.timesPerWeek !== habit.timesPerWeek
  ) {
    changes.timesPerWeek = next.timesPerWeek;
  }
  if (
    habit.scheduleType === 'DAILY' &&
    next.intervalDays !== null &&
    next.intervalDays !== habit.intervalDays
  ) {
    changes.intervalDays = next.intervalDays;
  }
  if (next.timeOfDay !== habit.timeOfDay) changes.timeOfDay = next.timeOfDay;
  return changes;
}

/**
 * What saving an edit means (plan 7.5's note): a new interval counts from today. `null` when
 * there's nothing to say.
 */
export function editNote(habit: HabitDto, values: HabitFormValues): string | null {
  const changes = changedFields(habit, values);
  return changes?.intervalDays !== undefined
    ? 'The new rhythm starts today. Past days keep the old one.'
    : null;
}

/** "= 1 h 30 min" next to a minutes field, from an hour up. */
export function minutesHint(minutes: number | null): string | null {
  return minutes !== null && Number.isInteger(minutes) && minutes >= 60
    ? `= ${formatMinutes(minutes)}`
    : null;
}
