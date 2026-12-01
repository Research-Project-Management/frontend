'use client';

import { useCallback, useContext } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import type { FluxMessage } from '../types/message';
import { aiNotify } from './notify';
import { executeUndoToUserMessage } from './turn-rewind';

export interface UseUndoToMessageOptions {
  messages: readonly FluxMessage[];
  chatId?: string | null;
  spaceId?: string | null;
  trimMessages: (keepCount: number) => void;
  resetThread: () => void;
  onSessionReset?: () => void;
  onRestorePrompt: (prompt: string) => void;
}

export function useUndoToMessage({
  messages,
  chatId,
  spaceId,
  trimMessages,
  resetThread,
  onSessionReset,
  onRestorePrompt,
}: UseUndoToMessageOptions) {
  const queryClient = useContext(QueryClientContext);

  return useCallback(
    async (
      targetMessageIndex: number,
      revertWorkspaceChanges = true,
    ): Promise<boolean> => {
      try {
        const res = await executeUndoToUserMessage({
          messages,
          targetMessageIndex,
          chatId,
          spaceId,
          revertWorkspaceChanges,
          queryClient,
        });

        if (res.keptMessageCount <= 0) {
          resetThread();
          onSessionReset?.();
        } else {
          trimMessages(res.keptMessageCount);
        }

        if (res.restoredPrompt) {
          onRestorePrompt(res.restoredPrompt);
        }
        return true;
      } catch (err: unknown) {
        aiNotify.error('Could not undo message', err, 'ai-undo-message');
        return false;
      }
    },
    [
      messages,
      chatId,
      spaceId,
      queryClient,
      trimMessages,
      resetThread,
      onSessionReset,
      onRestorePrompt,
    ],
  );
}
