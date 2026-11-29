import type { HabitDto, ReviewChangeDto, UndoBlockReason } from '@notch/shared';
import { http, HttpResponse } from 'msw';
import { API, apiError } from './auth';
import { server } from './server';
import { fakeHabit, nextId } from './structure-api';

export function reviewChange(
  fields: Partial<ReviewChangeDto> & Pick<ReviewChangeDto, 'habitId' | 'habitName'>,
): ReviewChangeDto {
  return {
    id: nextId(),
    kind: 'DELOAD',
    field: 'TARGET_VALUE',
    fromValue: 3600,
    toValue: 3300,
    effectiveFrom: '2026-11-16',
    undoDeadline: '2026-11-22T20:00:00.000Z',
    undoneAt: null,
    createdAt: '2026-11-16T06:00:00.000Z',
    canUndo: true,
    undoBlockedReason: null,
    ...fields,
  };
}

/**
 * `/target-changes/:id/undo` over in-memory changes. `onUndo` lets a test reflect an undo
 * elsewhere (e.g. drop Today's badge).
 */
export function mockUndoApi(
  changes: ReviewChangeDto[],
  options: { onUndo?: (change: ReviewChangeDto) => void } = {},
) {
  const calls: { method: string; path: string }[] = [];
  const refusals = new Map<string, UndoBlockReason>();

  server.use(
    http.post(`${API}/target-changes/:id/undo`, ({ params }) => {
      calls.push({ method: 'POST', path: `/target-changes/${params.id}/undo` });
      const change = changes.find((candidate) => candidate.id === params.id);
      const refusal = refusals.get(String(params.id));
      if (refusal || !change) {
        return apiError(409, 'UNDO_NOT_ALLOWED', 'Undo not allowed', { reason: refusal });
      }
      change.undoneAt = '2026-11-19T08:00:00.000Z';
      change.canUndo = false;
      change.undoBlockedReason = 'ALREADY_UNDONE';
      options.onUndo?.(change);
      const habit: HabitDto = fakeHabit({
        id: change.habitId,
        coreId: 'core-1',
        name: change.habitName,
        targetValue: change.fromValue,
      });
      return HttpResponse.json({ change, habit });
    }),
  );

  return {
    calls,
    /** The next undo of this change is refused with `reason`. */
    refuse: (changeId: string, reason: UndoBlockReason) => refusals.set(changeId, reason),
  };
}
