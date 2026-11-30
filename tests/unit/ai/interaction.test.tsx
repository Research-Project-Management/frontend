import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createStreamTurnState,
  reduceStreamEvent,
} from '@/features/ai/engine/stream-reducer';
import { HitlApprovalPart } from '@/features/ai/ui/parts/HitlApprovalPart';
import { TodoPart } from '@/features/ai/ui/parts/TodoPart';
import { SlashMenu } from '@/features/ai/ui/composer/SlashMenu';

describe('L3 Interaction: Todo, Plan Review, and Clarification', () => {
  it('upserts live todo list in stream reducer and resets cleanly on new turn', () => {
    let state = createStreamTurnState('m1');
    state = reduceStreamEvent(state, {
      type: 'todo-update',
      todos: [
        { content: 'Collect papers', status: 'in_progress' },
        { content: 'Draft outline', status: 'pending' },
      ],
    });
    expect(state.message.parts).toHaveLength(1);
    expect(state.message.parts[0]).toEqual({
      type: 'todo',
      todos: [
        { content: 'Collect papers', status: 'in_progress' },
        { content: 'Draft outline', status: 'pending' },
      ],
    });

    // Second update replaces in-place (no duplicate todo parts)
    state = reduceStreamEvent(state, {
      type: 'todo-update',
      todos: [
        { content: 'Collect papers', status: 'completed' },
        { content: 'Draft outline', status: 'in_progress' },
      ],
    });
    expect(state.message.parts).toHaveLength(1);
    expect(state.todoPartIndex).toBe(0);

    // Fresh turn starts with empty parts (no stale checklist bleed)
    const nextTurn = createStreamTurnState('m2');
    expect(nextTurn.message.parts).toHaveLength(0);
    expect(nextTurn.todoPartIndex).toBeNull();
  });

  it('renders TodoPart with progress count', () => {
    render(
      <TodoPart
        todos={[
          { content: 'Step 1', status: 'completed' },
          { content: 'Step 2', status: 'in_progress' },
        ]}
      />,
    );
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByText('Step 1')).toBeTruthy();
    expect(screen.getByText('Step 2')).toBeTruthy();
  });

  it('routes plan_review interrupt to PlanReviewCard and dispatches approval', () => {
    const onResume = vi.fn();
    render(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'int-plan',
          status: 'pending',
          interrupts: [
            {
              id: 'int-plan',
              kind: 'plan_review',
              plan: '# Literature Review Plan\n1. Search arXiv\n2. Summarize findings',
            },
          ],
        }}
        onResume={onResume}
      />,
    );
    expect(screen.getByText('Proposed Plan')).toBeTruthy();
    fireEvent.click(screen.getByText('Approve plan'));
    expect(onResume).toHaveBeenCalledWith([
      {
        interruptId: 'int-plan',
        decision: 'approve',
        editedArgs: { approved: true },
      },
    ]);
  });

  it('routes clarification interrupt to ClarificationCard and submits selected options', () => {
    const onResume = vi.fn();
    render(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'int-q',
          status: 'pending',
          interrupts: [
            {
              id: 'int-q',
              kind: 'clarification',
              questions: [
                {
                  id: 'fmt',
                  question: 'Which citation style?',
                  options: [{ label: 'IEEE' }, { label: 'APA' }],
                },
              ],
            },
          ],
        }}
        onResume={onResume}
      />,
    );
    fireEvent.click(screen.getByText('IEEE'));
    fireEvent.click(screen.getByText('Continue'));
    expect(onResume).toHaveBeenCalledWith([
      {
        interruptId: 'int-q',
        decision: 'approve',
        editedArgs: {
          answers: [{ id: 'fmt', selected: ['IEEE'] }],
        },
      },
    ]);
  });

  it('filters and selects slash commands in SlashMenu', () => {
    const onSelect = vi.fn();
    render(<SlashMenu query="/pl" onSelect={onSelect} />);
    expect(screen.getByText('/plan')).toBeTruthy();
    expect(screen.queryByText('/compact')).toBeNull();
    fireEvent.click(screen.getByText('/plan'));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'plan' }),
    );
  });
});
