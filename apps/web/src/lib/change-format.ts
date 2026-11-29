import {
  DECISION_REASON_TEXT,
  type HabitType,
  type TargetChangeKind,
  type TargetField,
} from '@notch/shared';
import { intervalText } from './habit-format';
import { percent } from './stats-format';

/** What a level-up or deload changed (from a Today habit's `change` or a review's). */
export interface ChangeLike {
  kind: TargetChangeKind;
  field: TargetField;
  fromValue: number;
  toValue: number;
}

/** The habit's type and unit, to say the values in its terms. */
export interface HabitUnits {
  type: HabitType;
  unit: string | null;
}

function number(field: TargetField, habit: HabitUnits, value: number): string {
  if (field === 'TIMES_PER_WEEK') {
    return `${value}×`;
  }
  return String(habit.type === 'DURATION' ? Math.round(value / 60) : value);
}

function suffix(field: TargetField, habit: HabitUnits): string {
  if (field === 'TIMES_PER_WEEK') {
    return ' a week';
  }
  if (habit.type === 'DURATION') {
    return ' min';
  }
  return habit.unit ? ` ${habit.unit}` : '';
}

/** One value in the habit's terms: "55 min", "3× a week", "25 pages", "Every 2 days". */
export const changeValue = (change: ChangeLike, habit: HabitUnits, value: number) =>
  change.field === 'INTERVAL_DAYS'
    ? intervalText(value)
    : `${number(change.field, habit, value)}${suffix(change.field, habit)}`;

/** "50 → 55 min", "4× → 3× a week", "Every 2 → 3 days", "Every day → every 2 days". */
export function changeValues(change: ChangeLike, habit: HabitUnits): string {
  const { field, fromValue, toValue } = change;
  if (field === 'INTERVAL_DAYS') {
    return fromValue > 1 && toValue > 1
      ? `Every ${fromValue} → ${toValue} days`
      : `${intervalText(fromValue)} → ${intervalText(toValue).toLowerCase()}`;
  }
  return `${number(field, habit, fromValue)} → ${number(field, habit, toValue)}${suffix(field, habit)}`;
}

export const changeArrow = (kind: TargetChangeKind) => (kind === 'DELOAD' ? '↓' : '↑');

/** The decision behind an automatic change: two strong weeks up, a tough one down. */
export const reasonForKind = (kind: TargetChangeKind) =>
  DECISION_REASON_TEXT[kind === 'DELOAD' ? 'STRUGGLING' : 'CONSISTENT'];

/** "Target moved from 50 to 55 min." */
export const movedText = (change: ChangeLike, habit: HabitUnits) =>
  `Target moved from ${number(change.field, habit, change.fromValue)} to ${changeValue(change, habit, change.toValue)}.`;

/** Plan 14's undo confirmation: "Back to 10 min. We'll check again next week." */
export const undoneMessage = (change: ChangeLike, habit: HabitUnits) =>
  `Back to ${changeValue(change, habit, change.fromValue)}. We'll check again next week.`;

/** "25% last week · 100% the week before", or null without either. */
export function ratesText(rate: number | null, previousRate: number | null): string | null {
  const parts = [
    rate !== null && `${percent(rate)} last week`,
    previousRate !== null && `${percent(previousRate)} the week before`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}
