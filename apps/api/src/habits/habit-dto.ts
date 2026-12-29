import { type HabitDto, toDateString } from '@notch/shared';
import type { Habit } from '../generated/prisma/client.js';

export function toHabitDto(habit: Habit): HabitDto {
  return {
    id: habit.id,
    coreId: habit.coreId,
    name: habit.name,
    type: habit.type,
    unit: habit.unit,
    targetValue: habit.targetValue,
    scheduleType: habit.scheduleType,
    daysOfWeek: habit.daysOfWeek,
    timesPerWeek: habit.timesPerWeek,
    intervalDays: habit.intervalDays,
    timeOfDay: habit.timeOfDay,
    longestStreak: habit.longestStreak,
    startDate: toDateString(habit.startDate),
    sortOrder: habit.sortOrder,
    archivedAt: habit.archivedAt?.toISOString() ?? null,
  };
}
