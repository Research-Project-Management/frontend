import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { fluxTransport } from '@/features/ai/transport/flux';
import { executeUndoToUserMessage } from '@/features/ai/engine/turn-rewind';
import type { FluxMessage, RevertibleTurnWidget } from '@/features/ai/types/message';
import { WidgetsPart } from '@/features/ai/ui/parts/WidgetsPart';
import { RewindMenu } from '@/features/ai/ui/parts/RewindMenu';
import { UserMessageBubble } from '@/features/ai/ui/parts/UserMessageBubble';
import { TooltipProvider } from '@/shared/components/ui/tooltip';

function buildWidget(): RevertibleTurnWidget {
  return {
    type: 'revertible_turn',
    title: 'Undo AI changes',
    data: {
      traceId: 'tr-1',
      spaceId: 'sp-1',
      count: 2,
      items: [
        { tool: 'create_work_item', entity_id: 'wi-1', label: 'Task 1' },
        { tool: 'create_page', entity_id: 'pg-1', label: 'Draft Page' },
      ],
    },
  };
}

describe('AI Turn Recovery (RevertControl & RewindMenu)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('RevertControl', () => {
    it('previews items, supports selective undo, and completes full revert', async () => {
      const revertSpy = vi
        .spyOn(fluxTransport, 'revertTurn')
        .mockResolvedValueOnce({
          trace_id: 'tr-1',
          space_id: 'sp-1',
          reverted_count: 1,
          results: [
            {
              tool: 'create_page',
              entity_id: 'pg-1',
              label: 'Draft Page',
              status: 'reverted',
            },
          ],
        })
        .mockResolvedValueOnce({
          trace_id: 'tr-1',
          space_id: 'sp-1',
          reverted_count: 1,
          results: [
            {
              tool: 'create_work_item',
              entity_id: 'wi-1',
              label: 'Task 1',
              status: 'reverted',
            },
          ],
        });

      render(<WidgetsPart widgets={[buildWidget()]} />);

      expect(screen.getByRole('button', { name: 'Undo (2)' })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
      expect(screen.getByText('Task 1')).toBeTruthy();
      expect(screen.getByText('Draft Page')).toBeTruthy();

      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[0]);

      fireEvent.click(
        screen.getByRole('button', { name: 'Undo selected (1)' }),
      );

      await waitFor(() => {
        expect(revertSpy).toHaveBeenCalledWith('tr-1', 'sp-1', ['pg-1']);
      });

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Undo (1)' })).toBeTruthy();
        expect(screen.getByText('(1 undone)')).toBeTruthy();
      });

      fireEvent.click(screen.getByRole('button', { name: 'Undo (1)' }));

      await waitFor(() => {
        expect(revertSpy).toHaveBeenCalledWith('tr-1', 'sp-1', ['wi-1']);
      });

      await waitFor(() => {
        expect(screen.getByText('Undid 2 changes')).toBeTruthy();
      });
    });

    it('runs one-click full turn undo without passing selective subset', async () => {
      const revertSpy = vi
        .spyOn(fluxTransport, 'revertTurn')
        .mockResolvedValueOnce({
          trace_id: 'tr-1',
          space_id: 'sp-1',
          reverted_count: 2,
          results: [
            {
              tool: 'create_page',
              entity_id: 'pg-1',
              label: 'Draft Page',
              status: 'reverted',
            },
            {
              tool: 'create_work_item',
              entity_id: 'wi-1',
              label: 'Task 1',
              status: 'reverted',
            },
          ],
        });

      render(<WidgetsPart widgets={[buildWidget()]} />);

      fireEvent.click(screen.getByRole('button', { name: 'Undo (2)' }));

      await waitFor(() => {
        expect(revertSpy).toHaveBeenCalledWith('tr-1', 'sp-1', undefined);
      });

      await waitFor(() => {
        expect(screen.getByText('Undid 2 changes')).toBeTruthy();
      });
    });

    it('renders legacy summary/entity_type items cleanly without generic Tool Execution noise', () => {
      const legacyWidget: RevertibleTurnWidget = {
        type: 'revertible_turn',
        title: 'Recent changes',
        data: {
          traceId: 'tr-legacy',
          spaceId: 'sp-1',
          count: 2,
          items: [
            {
              mutation_id: 'm-1',
              entity_type: 'label',
              entity_id: 'lbl-1',
              summary: 'ML',
            },
            {
              mutation_id: 'm-2',
              tool: 'create_work_item',
              entity_type: 'work_item',
              entity_id: 'wi-9',
              summary: 'Literature Review on Recent ML Advances',
            },
          ],
        },
      };

      render(<WidgetsPart widgets={[legacyWidget]} />);
      fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));

      expect(screen.getByText('ML')).toBeTruthy();
      expect(
        screen.getByText('Literature Review on Recent ML Advances'),
      ).toBeTruthy();
      expect(screen.getByText('Label')).toBeTruthy();
      expect(screen.getByText('Created work item')).toBeTruthy();
      expect(screen.queryByText('Tool Execution')).toBeNull();
    });
  });

  describe('RewindMenu', () => {
    it('loads checkpoints, deduplicates by turn message count, and rewinds to selected checkpoint', async () => {
      const listSpy = vi
        .spyOn(fluxTransport, 'listCheckpoints')
        .mockResolvedValueOnce({
          chat_id: 'chat-1',
          space_id: 'sp-1',
          checkpoints: [
            {
              checkpoint_id: 'ckpt-4b',
              message_count: 4,
              route: 'project_agent',
              preview: 'Create 5 tasks',
            },
            {
              checkpoint_id: 'ckpt-4a',
              message_count: 4,
              route: 'supervisor',
              preview: 'Create 5 tasks',
            },
            {
              checkpoint_id: 'ckpt-2',
              message_count: 2,
              route: 'direct',
              preview: 'Summarize this paper',
            },
          ],
        });

      const rewindSpy = vi
        .spyOn(fluxTransport, 'rewindThread')
        .mockResolvedValueOnce({
          chat_id: 'chat-1',
          space_id: 'sp-1',
          target_checkpoint_id: 'ckpt-2',
          new_checkpoint_id: 'ckpt-new',
          message_count: 2,
          reverted_count: 0,
          revert_results: [],
        });

      const onRewound = vi.fn();

      render(
        <RewindMenu
          chatId="chat-1"
          spaceId="sp-1"
          onRewound={onRewound}
        />,
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Rewind conversation' }),
      );

      await waitFor(() => {
        expect(listSpy).toHaveBeenCalledWith('chat-1', 'sp-1', 20);
      });

      expect(screen.getAllByText('Create 5 tasks')).toHaveLength(1);
      expect(screen.getByText('Summarize this paper')).toBeTruthy();

      fireEvent.click(screen.getByText('Summarize this paper'));

      await waitFor(() => {
        expect(rewindSpy).toHaveBeenCalledWith('chat-1', 'ckpt-2', 'sp-1');
        expect(onRewound).toHaveBeenCalledWith(2);
      });
    });

    it('forwards revertTraceIds from messages after target checkpoint boundary', async () => {
      vi.spyOn(fluxTransport, 'listCheckpoints').mockResolvedValueOnce({
        chat_id: 'chat-1',
        space_id: 'sp-1',
        checkpoints: [
          {
            checkpoint_id: 'ckpt-2',
            message_count: 2,
            route: 'direct',
            preview: 'Summarize this paper',
          },
        ],
      });

      const rewindSpy = vi
        .spyOn(fluxTransport, 'rewindThread')
        .mockResolvedValueOnce({
          chat_id: 'chat-1',
          space_id: 'sp-1',
          target_checkpoint_id: 'ckpt-2',
          new_checkpoint_id: 'ckpt-new',
          message_count: 2,
          reverted_count: 2,
          revert_results: [],
        });

      const threadMessages: FluxMessage[] = [
        { id: 'u1', role: 'user', content: 'Summarize this paper', parts: [] },
        { id: 'a1', role: 'assistant', content: 'Summary...', parts: [] },
        { id: 'u2', role: 'user', content: 'Create 2 tasks', parts: [] },
        {
          id: 'a2',
          role: 'assistant',
          content: 'Done.',
          parts: [{ type: 'widgets', widgets: [buildWidget()] }],
        },
      ];

      render(
        <RewindMenu
          chatId="chat-1"
          spaceId="sp-1"
          messages={threadMessages}
        />,
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Rewind conversation' }),
      );

      await waitFor(() => {
        expect(screen.getByText('Summarize this paper')).toBeTruthy();
      });

      fireEvent.click(screen.getByText('Summarize this paper'));

      await waitFor(() => {
        expect(rewindSpy).toHaveBeenCalledWith('chat-1', 'ckpt-2', 'sp-1', [
          'tr-1',
        ]);
      });
    });
  });

  describe('UserMessageBubble & Per-Message Undo', () => {
    it('executes 1-click undo when no workspace mutations exist after the message', async () => {
      const onUndo = vi.fn().mockResolvedValue(true);
      const userMsg: FluxMessage = {
        id: 'u-1',
        role: 'user',
        content: 'thực thi',
        createdAt: new Date().toISOString(),
        parts: [],
      };

      render(
        <TooltipProvider>
          <UserMessageBubble
            message={userMsg}
            affectedMutationCount={0}
            onUndo={onUndo}
          />
        </TooltipProvider>,
      );

      expect(screen.getByText('just now')).toBeTruthy();
      fireEvent.click(
        screen.getByRole('button', { name: 'Undo from this message' }),
      );

      await waitFor(() => {
        expect(onUndo).toHaveBeenCalledWith(true);
      });
    });

    it('opens confirmation popover when workspace mutations exist and supports both Undo & revert and Rewind chat', async () => {
      const onUndo = vi.fn().mockResolvedValue(true);
      const userMsg: FluxMessage = {
        id: 'u-2',
        role: 'user',
        content: 'Create 8 tasks in Backlog',
        parts: [],
      };

      render(
        <TooltipProvider>
          <UserMessageBubble
            message={userMsg}
            affectedMutationCount={8}
            onUndo={onUndo}
          />
        </TooltipProvider>,
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Undo from this message (8 workspace changes)',
        }),
      );

      expect(screen.getByText('Undo from this message?')).toBeTruthy();
      expect(
        screen.getByRole('button', { name: 'Undo & revert' }),
      ).toBeTruthy();

      fireEvent.click(screen.getByRole('checkbox'));
      expect(screen.getByRole('button', { name: 'Rewind chat' })).toBeTruthy();

      fireEvent.click(screen.getByRole('checkbox'));
      fireEvent.click(screen.getByRole('button', { name: 'Undo & revert' }));

      await waitFor(() => {
        expect(onUndo).toHaveBeenCalledWith(true);
      });
    });

    it('executeUndoToUserMessage rewinds to matching checkpoint, passes revertTraceIds, and returns restored prompt', async () => {
      vi.spyOn(fluxTransport, 'listCheckpoints').mockResolvedValueOnce({
        chat_id: 'chat-1',
        space_id: 'sp-1',
        checkpoints: [
          {
            checkpoint_id: 'ckpt-4',
            message_count: 4,
            preview: 'thực thi',
          },
          {
            checkpoint_id: 'ckpt-2',
            message_count: 2,
            preview: 'lên kế hoạch ML',
          },
        ],
      });

      const rewindSpy = vi
        .spyOn(fluxTransport, 'rewindThread')
        .mockResolvedValueOnce({
          chat_id: 'chat-1',
          space_id: 'sp-1',
          target_checkpoint_id: 'ckpt-2',
          new_checkpoint_id: 'ckpt-2b',
          message_count: 2,
          reverted_count: 2,
          revert_results: [],
        });

      const messages: FluxMessage[] = [
        { id: 'u1', role: 'user', content: 'lên kế hoạch ML', parts: [] },
        { id: 'a1', role: 'assistant', content: 'Đây là kế hoạch...', parts: [] },
        { id: 'u2', role: 'user', content: 'thực thi', parts: [] },
        {
          id: 'a2',
          role: 'assistant',
          content: 'Đã tạo xong!',
          parts: [{ type: 'widgets', widgets: [buildWidget()] }],
        },
      ];

      const result = await executeUndoToUserMessage({
        messages,
        targetMessageIndex: 2,
        chatId: 'chat-1',
        spaceId: 'sp-1',
        revertWorkspaceChanges: true,
      });

      expect(rewindSpy).toHaveBeenCalledWith('chat-1', 'ckpt-2', 'sp-1', [
        'tr-1',
      ]);
      expect(result).toEqual({
        keptMessageCount: 2,
        sessionDeleted: false,
        restoredPrompt: 'thực thi',
        restoredAttachments: [],
        revertedCount: 2,
      });
    });
  });
});
