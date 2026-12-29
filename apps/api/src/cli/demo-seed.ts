import type { INestApplicationContext } from '@nestjs/common';
import {
  addDays,
  daysToMask,
  fromDateString,
  isoWeekday,
  isScheduledOn,
  type LocalDate,
  longestStreak,
  monthOf,
  monthStart,
  scheduleOn,
  targetOn,
  weekStartOf,
} from '@notch/shared';
import type { HabitType, ScheduleType, TimeOfDay } from '../generated/prisma/client.js';
import { historyOf, scheduleOf, toChangeLite } from '../habits/habit-history.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const DEMO_USERNAME = 'demo';
export const DEMO_PASSWORD = 'demo-password';

interface DayContext {
  today: LocalDate;
  due: boolean;
  /** The target in effect on the day, after any edit. */
  target: number;
}

interface DemoHabit {
  name: string;
  core: 'Health' | 'Mind' | 'Career';
  type: HabitType;
  unit?: string;
  /** The current target. */
  target: number;
  scheduleType: ScheduleType;
  daysOfWeek?: number[];
  timesPerWeek?: number;
  /** DAILY only, defaults to 1. */
  intervalDays?: number;
  timeOfDay: TimeOfDay;
  /** A manual edit partway through: before `from` the old value applied. */
  edit?: { field: 'TARGET_VALUE' | 'DAYS_OF_WEEK'; from: LocalDate; oldValue: number };
  /** The day's logged value, or undefined for no log. */
  value: (date: LocalDate, ctx: DayContext) => number | undefined;
}

/**
 * The demo account's habits and what was logged each day, relative to `today`. Every type and
 * schedule appears (Run is every 2 days), and one target edit and one weekday edit happen partway
 * through.
 */
function demoHabits(today: LocalDate): DemoHabit[] {
  const week = weekStartOf(today);
  const thisWeek = (date: LocalDate) => date >= week;
  const hitIfDue = (_date: LocalDate, { due, target }: DayContext) => (due ? target : undefined);

  return [
    {
      name: 'Cold shower',
      core: 'Health',
      type: 'TOGGLE',
      target: 1,
      scheduleType: 'DAILY',
      timeOfDay: 'MORNING',
      // Missed 5 days ago.
      value: (date, ctx) => (date === addDays(ctx.today, -5) ? undefined : hitIfDue(date, ctx)),
    },
    {
      name: 'Read',
      core: 'Mind',
      type: 'COUNT',
      unit: 'pages',
      target: 25,
      scheduleType: 'DAILY',
      timeOfDay: 'EVENING',
      edit: { field: 'TARGET_VALUE', from: addDays(week, -14), oldValue: 20 },
      // 10 pages yesterday (a miss), nothing yet today.
      value: (date, ctx) =>
        date === ctx.today ? undefined : date === addDays(ctx.today, -1) ? 10 : hitIfDue(date, ctx),
    },
    {
      name: 'Meditate',
      core: 'Mind',
      type: 'DURATION',
      target: 600,
      scheduleType: 'DAILY',
      timeOfDay: 'MORNING',
      // Half done today.
      value: (date, ctx) => (date === ctx.today ? 300 : hitIfDue(date, ctx)),
    },
    {
      name: 'Gym',
      core: 'Health',
      type: 'TOGGLE',
      target: 1,
      scheduleType: 'TIMES_PER_WEEK',
      timesPerWeek: 3,
      timeOfDay: 'ANYTIME',
      // Mon/Wed/Fri in past weeks; Mon/Tue so far this week.
      value: (date) =>
        (thisWeek(date) ? [1, 2] : [1, 3, 5]).includes(isoWeekday(date)) ? 1 : undefined,
    },
    {
      name: 'Strength',
      core: 'Health',
      type: 'COUNT',
      unit: 'reps',
      target: 30,
      scheduleType: 'SPECIFIC_DAYS',
      daysOfWeek: [1, 3, 5],
      timeOfDay: 'ANYTIME',
      // Tue/Thu until 3 weeks ago, Mon/Wed/Fri since. Never missed.
      edit: { field: 'DAYS_OF_WEEK', from: addDays(week, -21), oldValue: daysToMask([2, 4]) },
      value: (date, ctx) => (date === ctx.today ? undefined : hitIfDue(date, ctx)),
    },
    {
      name: 'Deep work',
      core: 'Career',
      type: 'DURATION',
      target: 3600,
      scheduleType: 'TIMES_PER_WEEK',
      timesPerWeek: 4,
      timeOfDay: 'AFTERNOON',
      // Mon–Thu each week, but only Monday last week; this week Mon–Wed, and half an hour today.
      value: (date, ctx) => {
        if (date === ctx.today) {
          return 1800;
        }
        const days = thisWeek(date) ? [1, 2, 3] : date >= addDays(week, -7) ? [1] : [1, 2, 3, 4];
        return days.includes(isoWeekday(date)) ? ctx.target : undefined;
      },
    },
    {
      name: 'Journal',
      core: 'Mind',
      type: 'TOGGLE',
      target: 1,
      scheduleType: 'SPECIFIC_DAYS',
      daysOfWeek: [6, 7],
      timeOfDay: 'EVENING',
      value: (date, ctx) => (date === ctx.today ? undefined : hitIfDue(date, ctx)),
    },
    {
      name: 'Run',
      core: 'Health',
      type: 'TOGGLE',
      target: 1,
      scheduleType: 'DAILY',
      intervalDays: 2,
      timeOfDay: 'MORNING',
      value: hitIfDue,
    },
  ];
}

export interface SeedDemoOptions {
  /** Defaults to `demo`. Playwright seeds a user of its own per spec. */
  username?: string;
  today: LocalDate;
  timezone: string;
  passwordHash: string;
}

/**
 * Creates the demo user (replacing an existing one) with 8 weeks of history through `today`, a few
 * day notes and this month's to-dos.
 * Deterministic for a given `today`.
 */
export async function seedDemo(
  app: INestApplicationContext,
  { username = DEMO_USERNAME, today, timezone, passwordHash }: SeedDemoOptions,
): Promise<{ userId: string; habitIds: Record<string, string> }> {
  const prisma = app.get(PrismaService);
  const specs = demoHabits(today);
  const start = addDays(weekStartOf(today), -56);

  const { userId, habitIds } = await createAccount(prisma, specs, {
    username,
    start,
    timezone,
    passwordHash,
  });
  const specByHabitId = new Map(specs.map((spec) => [habitIds[spec.name]!, spec]));

  const habits = await prisma.habit.findMany({
    where: { userId },
    include: { targetChanges: true },
  });
  const logs = [];
  for (let date = start; date <= today; date = addDays(date, 1)) {
    for (const habit of habits) {
      const changes = habit.targetChanges.map(toChangeLite);
      const target = targetOn(date, habit.targetValue, changes);
      const due = isScheduledOn(scheduleOn(date, scheduleOf(habit), changes), date);
      const value = specByHabitId.get(habit.id)!.value(date, { today, due, target });
      if (value !== undefined && value > 0) {
        logs.push({
          habitId: habit.id,
          userId,
          date: fromDateString(date),
          value,
          targetSnapshot: target,
        });
      }
    }
  }
  await prisma.habitLog.createMany({ data: logs });

  const withLogs = await prisma.habit.findMany({
    where: { userId },
    include: { targetChanges: true, logs: true },
  });
  for (const habit of withLogs) {
    await prisma.habit.update({
      where: { id: habit.id },
      data: {
        longestStreak: longestStreak(historyOf(habit, habit.targetChanges, habit.logs), today),
      },
    });
  }
  await seedNotesAndTodos(prisma, userId, today);
  return { userId, habitIds };
}

/** A few day notes (one still to come) and this month's to-dos, two of them done. */
async function seedNotesAndTodos(prisma: PrismaService, userId: string, today: LocalDate) {
  const week = weekStartOf(today);
  await prisma.dayNote.createMany({
    data: [
      { date: addDays(week, -18), text: 'Dentist 10:00' },
      { date: addDays(week, -12), text: 'Family dinner' },
      { date: addDays(week, -4), text: 'Project deadline' },
      { date: addDays(week, 9), text: 'Travel day, early flight' },
    ].map((note) => ({ userId, date: fromDateString(note.date), text: note.text })),
  });
  const month = fromDateString(monthStart(monthOf(today)));
  await prisma.todoItem.createMany({
    data: [
      { title: 'Book dentist', done: true },
      { title: 'Renew gym membership', done: true },
      { title: 'Finish current book', done: false },
      { title: "Plan next year's goals", done: false },
      { title: 'Back up laptop', done: false },
    ].map((todo, sortOrder) => ({
      userId,
      month,
      title: todo.title,
      sortOrder,
      doneAt: todo.done ? fromDateString(today) : null,
    })),
  });
}

async function createAccount(
  prisma: PrismaService,
  specs: DemoHabit[],
  ctx: {
    username: string;
    start: LocalDate;
    timezone: string;
    passwordHash: string;
  },
): Promise<{ userId: string; habitIds: Record<string, string> }> {
  return prisma.$transaction(async (tx) => {
    await tx.user.deleteMany({ where: { username: ctx.username } });
    const user = await tx.user.create({
      data: {
        username: ctx.username,
        passwordHash: ctx.passwordHash,
        name: 'Demo',
        timezone: ctx.timezone,
        onboardedAt: fromDateString(ctx.start),
      },
    });

    const cores = new Map<string, string>();
    for (const [sortOrder, [name, color, icon]] of [
      ['Health', 'emerald', 'heart-pulse'],
      ['Mind', 'violet', 'brain'],
      ['Career', 'indigo', 'briefcase'],
    ].entries()) {
      const core = await tx.core.create({
        data: { userId: user.id, name: name!, color: color!, icon: icon!, sortOrder },
      });
      cores.set(name!, core.id);
    }

    const habitIds: Record<string, string> = {};
    for (const [sortOrder, spec] of specs.entries()) {
      const habit = await tx.habit.create({
        data: {
          userId: user.id,
          coreId: cores.get(spec.core)!,
          name: spec.name,
          type: spec.type,
          unit: spec.unit ?? null,
          targetValue: spec.target,
          scheduleType: spec.scheduleType,
          daysOfWeek: spec.daysOfWeek ?? [],
          timesPerWeek: spec.timesPerWeek ?? null,
          intervalDays: spec.scheduleType === 'DAILY' ? (spec.intervalDays ?? 1) : null,
          timeOfDay: spec.timeOfDay,
          startDate: fromDateString(ctx.start),
          sortOrder,
        },
      });
      if (spec.edit) {
        await tx.targetChange.create({
          data: {
            habitId: habit.id,
            field: spec.edit.field,
            fromValue: spec.edit.oldValue,
            toValue:
              spec.edit.field === 'TARGET_VALUE' ? spec.target : daysToMask(spec.daysOfWeek ?? []),
            effectiveFrom: fromDateString(spec.edit.from),
            createdAt: fromDateString(spec.edit.from),
          },
        });
      }
      habitIds[spec.name] = habit.id;
    }
    return { userId: user.id, habitIds };
  });
}
