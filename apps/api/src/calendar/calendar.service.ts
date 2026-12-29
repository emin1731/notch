import { Injectable } from '@nestjs/common';
import {
  buildHeatmap,
  type CalendarDto,
  type CalendarHabit,
  fromDateString,
  habitWindow,
  type LocalDate,
  todayIn,
  toDateString,
} from '@notch/shared';
import type { AuthUser } from '../auth/request-auth.js';
import { Clock } from '../clock/clock.js';
import { historyOf } from '../habits/habit-history.js';
import { NotesService } from '../notes/notes.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Every habit day by day over a range, with the day notes: a month on Logs, a week on Today.
 * Read-only, computed from the full history like the stats.
 */
@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly notes: NotesService,
  ) {}

  async between(user: AuthUser, from: LocalDate, to: LocalDate): Promise<CalendarDto> {
    const today = todayIn(user.timezone, this.clock.now());
    // Days run up to today; a range wholly in the future still lists its habits, with no days.
    const lastDay = to < today ? to : today;

    const habits = await this.prisma.habit.findMany({
      where: { userId: user.id, startDate: { lte: fromDateString(to) } },
      include: {
        targetChanges: true,
        logs: {
          where: { date: { gte: fromDateString(from), lte: fromDateString(lastDay) } },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    const rows = habits.flatMap((habit): CalendarHabit[] => {
      const startDate = toDateString(habit.startDate);
      const archiveDate = habit.archivedAt ? todayIn(user.timezone, habit.archivedAt) : null;
      const active = habitWindow({ startDate, archiveDate }, { from, to });
      if (!active) {
        return [];
      }
      const shown = active.to < lastDay ? active : { from: active.from, to: lastDay };
      return [
        {
          habitId: habit.id,
          name: habit.name,
          type: habit.type,
          unit: habit.unit,
          scheduleType: habit.scheduleType,
          startDate,
          archived: habit.archivedAt !== null,
          days:
            shown.from <= shown.to
              ? buildHeatmap(
                  historyOf(habit, habit.targetChanges, habit.logs),
                  shown,
                  habit.targetValue,
                )
              : [],
        },
      ];
    });

    return { from, to, habits: rows, notes: await this.notes.between(user.id, from, to) };
  }
}
