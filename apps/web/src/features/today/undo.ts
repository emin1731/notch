import {
  type TargetChangeKind,
  UNDO_BLOCK_REASON_TEXT,
  UNDO_BLOCK_REASONS,
  type UndoBlockReason,
  type UndoResult,
} from '@notch/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, isApiError } from '@/lib/api-client';
import { apiErrorMessage } from '@/lib/forms';
import { invalidate, queryKeys } from '@/lib/query-keys';

const undoChange = (changeId: string) => api.post<UndoResult>(`/target-changes/${changeId}/undo`);

const isUndoBlockReason = (value: unknown): value is UndoBlockReason =>
  (UNDO_BLOCK_REASONS as readonly unknown[]).includes(value);

/**
 * Undoes a level-up or deload. `done` is the toast on success (plan 14: "Back to 10 min…"). A
 * refused undo says why, in the same words as the badge.
 */
export function useUndoChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ changeId }: { changeId: string; done: string }) => undoChange(changeId),
    onSuccess: (result, { done }) => {
      toast.success(done);
      return invalidate.undo(client, { habitId: result.habit.id });
    },
    onError: (error) => {
      const reason = isApiError(error) ? error.details?.reason : undefined;
      toast.error(
        isApiError(error, 'UNDO_NOT_ALLOWED') && isUndoBlockReason(reason)
          ? `${UNDO_BLOCK_REASON_TEXT[reason]}.`
          : apiErrorMessage(error),
      );
      // Whatever blocked it changed since the page loaded: show the current state.
      void client.invalidateQueries({ queryKey: queryKeys.today.all });
    },
  });
}

/** What a change's explanation ends on: credit for a level-up, reassurance for a deload. */
export function closingLine(kind: TargetChangeKind): string {
  if (kind === 'LEVEL_UP') {
    return "You've earned it.";
  }
  return kind === 'DELOAD' ? "This isn't a step back." : '';
}
