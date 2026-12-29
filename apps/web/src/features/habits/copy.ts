import type { HabitDto } from '@notch/shared';
import { streakText } from '@/lib/stats-format';

/** Plan section 14: "Streak reset. Your longest is still 21 days. Go beat it." */
export const streakResetText = (habit: Pick<HabitDto, 'longestStreak' | 'scheduleType'>) =>
  `Streak reset. Your longest is still ${streakText(habit.longestStreak, habit.scheduleType)}. Go beat it.`;

/** The delete confirmation, wherever a habit can be deleted. */
export const DELETE_HABIT_TEXT =
  "This deletes all its logs. It can't be undone. To stop it without losing anything, archive it instead.";
