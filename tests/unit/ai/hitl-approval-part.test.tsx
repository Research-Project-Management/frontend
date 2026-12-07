import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  HitlApprovalPart,
  type HitlPartData,
} from '@/features/ai/ui/parts/HitlApprovalPart';

afterEach(() => {
  cleanup();
});

function makeTrashPart(overrides?: Partial<HitlPartData>): HitlPartData {
  return {
    type: 'hitl',
    interruptId: 'lib-2-0-trash_items',
    status: 'pending',
    interrupts: [
      {
        id: 'lib-2-0-trash_items',
        tool: 'trash_items',
        description:
          'Move 1 library item to Trash: "Attention Is All You Need"',
        args: {
          item_ids: ['01a1b589-753d-750e-b599-a658c4596a86'],
          items: [
            {
              id: '01a1b589-753d-750e-b599-a658c4596a86',
              title: 'Attention Is All You Need',
            },
          ],
        },
        allowedDecisions: ['approve', 'reject'],
      },
    ],
    ...overrides,
  };
}

describe('HitlApprovalPart', () => {
  it('renders structured trash_items confirmation, hides raw JSON/UUIDs, and dispatches Accept/Reject decisions', () => {
    const onResume = vi.fn();
    render(<HitlApprovalPart part={makeTrashPart()} onResume={onResume} />);

    const region = screen.getByRole('region', { name: 'Move to Trash' });
    expect(region).toHaveAttribute('aria-busy', 'false');
    expect(screen.getByRole('heading', { level: 4, name: 'Move to Trash' })).toBeInTheDocument();
    expect(screen.getByText('Attention Is All You Need')).toBeInTheDocument();
    expect(screen.queryByText('01a1b589')).not.toBeInTheDocument();
    expect(screen.queryByText(/"item_ids"/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(onResume).toHaveBeenCalledWith([
      { decision: 'approve', interruptId: 'lib-2-0-trash_items' },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onResume).toHaveBeenCalledWith([
      { decision: 'reject', interruptId: 'lib-2-0-trash_items' },
    ]);
  });

  it('renders merge_duplicates with Keep and Merge badges and Accept/Reject CTAs', () => {
    const part: HitlPartData = {
      type: 'hitl',
      interruptId: 'lib-3-0-merge_duplicates',
      status: 'pending',
      interrupts: [
        {
          id: 'lib-3-0-merge_duplicates',
          tool: 'merge_duplicates',
          args: {
            primary_item_id: '11111111-1111-4111-8111-111111111111',
            primary_title: 'Deep Residual Learning',
            duplicate_item_ids: ['22222222-2222-4222-8222-222222222222'],
            duplicates: [
              {
                id: '22222222-2222-4222-8222-222222222222',
                title: 'Deep Residual Learning (Duplicate)',
              },
            ],
          },
        },
      ],
    };

    render(<HitlApprovalPart part={part} onResume={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 4, name: 'Merge Duplicates' })).toBeInTheDocument();
    expect(screen.getByText('Keep')).toBeInTheDocument();
    expect(screen.getByText('Merge')).toBeInTheDocument();
    expect(screen.getByText('Deep Residual Learning')).toBeInTheDocument();
    expect(screen.getByText('Deep Residual Learning (Duplicate)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
  });

  it('strips legacy UUID suffix from generic descriptions and formats fields', () => {
    const part: HitlPartData = {
      type: 'hitl',
      interruptId: 'gen-1',
      status: 'pending',
      interrupts: [
        {
          id: 'gen-1',
          tool: 'create_work_item',
          description:
            'Create task for "Paper review" (01a1b589-753d-750e-b599-a658c4596a86)',
          args: {
            priority: 'high',
            assignee: 'Dr. Lan',
          },
        },
      ],
    };

    render(<HitlApprovalPart part={part} onResume={vi.fn()} />);

    expect(screen.getByText('Create task for "Paper review"')).toBeInTheDocument();
    expect(screen.getByText('Priority')).toBeInTheDocument();
    expect(screen.getByText('high')).toBeInTheDocument();
    expect(screen.getByText('Assignee')).toBeInTheDocument();
    expect(screen.getByText('Dr. Lan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
  });

  it('handles submitting, approved/rejected collapse, and empty interrupts states', () => {
    const { rerender, container } = render(
      <HitlApprovalPart
        part={makeTrashPart({ status: 'submitting' })}
        onResume={vi.fn()}
      />,
    );

    expect(screen.getByRole('region')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Applying…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();

    rerender(
      <HitlApprovalPart
        part={makeTrashPart({ status: 'approved' })}
        onResume={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <HitlApprovalPart
        part={makeTrashPart({ status: 'rejected', reason: 'Keep this reference.' })}
        onResume={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'empty-1',
          status: 'pending',
          interrupts: [],
        }}
        onResume={vi.fn()}
      />,
    );
    expect(
      screen.getByText('Review and confirm this action before continuing.'),
    ).toBeInTheDocument();
  });

  it('renders Phase 2 editor HITL headings, Accept/Reject CTAs, and dispatches approve/reject', () => {
    const onResume = vi.fn();
    const { rerender } = render(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'intr-resolve-1',
          status: 'pending',
          interrupts: [
            {
              id: 'intr-resolve-1',
              tool: 'resolve_citation',
              description: 'Resolve DOI/arXiv 1706.03762 and append to references.bib',
              args: { identifier: '1706.03762', target_bib_file: 'references.bib' },
              allowedDecisions: ['approve', 'reject'],
            },
          ],
        }}
        onResume={onResume}
      />,
    );

    expect(screen.getByRole('heading', { level: 4, name: 'Resolve Citation' })).toBeInTheDocument();
    const resolveBtn = screen.getByRole('button', { name: 'Accept' });
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    fireEvent.click(resolveBtn);
    expect(onResume).toHaveBeenCalledWith([
      { interruptId: 'intr-resolve-1', decision: 'approve' },
    ]);

    onResume.mockClear();
    rerender(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'intr-bibtex-1',
          status: 'pending',
          interrupts: [
            {
              id: 'intr-bibtex-1',
              tool: 'add_bibtex_entries',
              description: 'Append 1 BibTeX entry into references.bib',
              args: { target_bib_file: 'references.bib' },
              allowedDecisions: ['approve', 'reject'],
            },
          ],
        }}
        onResume={onResume}
      />,
    );
    expect(screen.getByRole('heading', { level: 4, name: 'Add BibTeX Entries' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();

    rerender(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'intr-sync-1',
          status: 'pending',
          interrupts: [
            {
              id: 'intr-sync-1',
              tool: 'sync_library_citations',
              description: 'Sync Library collection col-1 into references.bib',
              args: { collection_id: 'col-1', target_bib_file: 'references.bib' },
              allowedDecisions: ['approve', 'reject'],
            },
          ],
        }}
        onResume={onResume}
      />,
    );
    expect(screen.getByRole('heading', { level: 4, name: 'Sync Library Citations' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();

    rerender(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'intr-sug-1',
          status: 'pending',
          interrupts: [
            {
              id: 'intr-sug-1',
              tool: 'create_review_suggestion',
              description: 'Create Track Changes insert suggestion in sections/method.tex',
              args: { file_path: 'sections/method.tex', change_type: 'insert' },
              allowedDecisions: ['approve', 'reject'],
            },
          ],
        }}
        onResume={onResume}
      />,
    );
    expect(screen.getByRole('heading', { level: 4, name: 'Create Suggestion' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onResume).toHaveBeenCalledWith([
      { interruptId: 'intr-sug-1', decision: 'reject' },
    ]);
  });

  it('renders Phase 1 project HITL destructive headings, CTAs, and dispatches approve/reject', () => {
    const onResume = vi.fn();
    const { rerender } = render(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'intr-del-wi-1',
          status: 'pending',
          interrupts: [
            {
              id: 'intr-del-wi-1',
              tool: 'delete_work_item',
              description: 'Delete work item `FLUX-1`',
              args: { work_item_id: 'wi-1', mode: 'delete' },
              allowedDecisions: ['approve', 'reject'],
            },
          ],
        }}
        onResume={onResume}
      />,
    );

    expect(screen.getByRole('heading', { level: 4, name: 'Delete Work Item' })).toBeInTheDocument();
    const deleteBtn = screen.getByRole('button', { name: 'Accept' });
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    fireEvent.click(deleteBtn);
    expect(onResume).toHaveBeenCalledWith([
      { interruptId: 'intr-del-wi-1', decision: 'approve' },
    ]);

    onResume.mockClear();
    rerender(
      <HitlApprovalPart
        part={{
          type: 'hitl',
          interruptId: 'intr-rem-mem-1',
          status: 'pending',
          interrupts: [
            {
              id: 'intr-rem-mem-1',
              tool: 'remove_project_member',
              description: 'Remove member `An Tran` from project',
              args: { member: 'An Tran' },
              allowedDecisions: ['approve', 'reject'],
            },
          ],
        }}
        onResume={onResume}
      />,
    );

    expect(screen.getByRole('heading', { level: 4, name: 'Remove Member' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onResume).toHaveBeenCalledWith([
      { interruptId: 'intr-rem-mem-1', decision: 'reject' },
    ]);
  });
});
