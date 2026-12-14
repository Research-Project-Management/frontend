import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  ToolPart,
  ToolTraceGroup,
  type TracePartData,
} from '@/features/ai/ui/parts/ToolPart';
import type { ToolPartData } from '@/features/ai/ui/registry/tools';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ToolPart & ToolTraceGroup UX redesign', () => {
  const singleToolDone: ToolPartData = {
    type: 'tool',
    toolCallId: 'call-1',
    toolName: 'propose_edit',
    status: 'done',
    input: {
      title: 'Remove placeholder abstract section and update introduction',
    },
    output: { ok: true, patch_count: 1 },
  };

  it('flattens single tool calls with past-tense completion label', () => {
    const items: TracePartData[] = [singleToolDone];
    render(<ToolTraceGroup items={items} />);

    expect(screen.queryByText(/1 step/i)).toBeNull();
    expect(screen.getByText('Proposed edit')).toBeDefined();
    expect(
      screen.getByText(
        '· Remove placeholder abstract section and update introduction',
      ),
    ).toBeDefined();
    expect(screen.getByLabelText('Completed')).toBeDefined();
  });

  it('toggles inspector details and copies payload in single tool view when advisory is present', () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    const toolWithAdvisory: ToolPartData = {
      ...singleToolDone,
      advisory: 'Citation key checked against references.bib.',
    };

    render(<ToolPart part={toolWithAdvisory} />);

    expect(screen.queryByText(/propose_edit/)).toBeNull();
    expect(screen.queryByText('Citation key checked against references.bib.')).toBeNull();

    const detailsBtn = screen.getByRole('button', { name: /details/i });
    fireEvent.click(detailsBtn);

    expect(screen.queryByText(/propose_edit/)).toBeNull();
    expect(screen.getAllByText('Proposed edit')).toHaveLength(2);
    expect(screen.getByText('Citation key checked against references.bib.')).toBeDefined();
    expect(
      screen.getAllByText(/Remove placeholder abstract section/),
    ).toHaveLength(1);

    const copyBtn = screen.getByRole('button', { name: /copy json/i });
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const copiedPayload = JSON.parse(writeTextMock.mock.calls[0][0]) as {
      tool?: string;
      status?: string;
      output?: { patch_count?: number };
    };
    expect(copiedPayload.tool).toBe('propose_edit');
    expect(copiedPayload.status).toBe('done');
    expect(copiedPayload.output?.patch_count).toBe(1);

    const hideBtn = screen.getByRole('button', { name: /hide/i });
    fireEvent.click(hideBtn);
    expect(screen.queryByText('Citation key checked against references.bib.')).toBeNull();
  });

  it('renders accordion summary with preview when collapsed and past-tense steps when expanded', () => {
    const multiTools: TracePartData[] = [
      {
        type: 'tool',
        toolCallId: 'call-1',
        toolName: 'list_files',
        status: 'done',
        input: { path: 'src/' },
        output: { files: ['main.tex'] },
      },
      {
        type: 'tool',
        toolCallId: 'call-2',
        toolName: 'propose_edit',
        status: 'done',
        input: { title: 'Insert reference' },
        output: { ok: true },
      },
    ];

    render(<ToolTraceGroup items={multiTools} />);

    const summaryBtn = screen.getByRole('button', {
      name: /2 steps completed/i,
    });
    expect(summaryBtn).toBeDefined();
    expect(screen.getByText('· Listed files, Proposed edit')).toBeDefined();

    fireEvent.click(summaryBtn);
    expect(screen.getByText('Listed files')).toBeDefined();
    expect(screen.getByText('· 1 file')).toBeDefined();
    expect(screen.getByText('Proposed edit')).toBeDefined();
  });

  it('groups consecutive label creations inline and surfaces work-item identifier + assigned labels', () => {
    const batchTools: TracePartData[] = [
      {
        type: 'tool',
        toolCallId: 'lbl-1',
        toolName: 'create_label',
        status: 'done',
        input: { name: 'ML' },
        output: { id: 'l1', name: 'ML' },
      },
      {
        type: 'tool',
        toolCallId: 'lbl-2',
        toolName: 'create_label',
        status: 'done',
        input: { name: 'research' },
        output: { id: 'l2', name: 'research' },
      },
      {
        type: 'tool',
        toolCallId: 'lbl-3',
        toolName: 'create_label',
        status: 'done',
        input: { name: 'implementation' },
        output: { id: 'l3', name: 'implementation' },
      },
      {
        type: 'tool',
        toolCallId: 'wi-1',
        toolName: 'create_work_item',
        status: 'done',
        input: {
          title: 'Literature Review on Recent ML Advances',
          labels: ['ML', 'research'],
          priority: 'high',
        },
        output: {
          work_item: {
            id: 'w1',
            identifier: 'FLUX-28',
            title: 'Literature Review on Recent ML Advances',
          },
        },
      },
      {
        type: 'tool',
        toolCallId: 'wi-2',
        toolName: 'create_work_item',
        status: 'done',
        input: {
          title: 'Model Architecture Design',
          labels: [],
        },
        output: {
          work_item: {
            id: 'w2',
            identifier: 'FLUX-29',
            title: 'Model Architecture Design',
          },
        },
      },
    ];

    render(<ToolTraceGroup items={batchTools} />);

    const summaryBtn = screen.getByRole('button', {
      name: /5 steps completed/i,
    });
    expect(
      screen.getByText('· Created 3 labels, Created 2 work items'),
    ).toBeDefined();

    fireEvent.click(summaryBtn);

    // 3 label calls collapsed into 1 inline row
    expect(screen.getByText('Created 3 labels')).toBeDefined();
    expect(screen.getByText('· ML, research, implementation')).toBeDefined();

    // 2 work item calls grouped under 1 shared header with identifier + label chips
    expect(screen.getByText('Created 2 work items')).toBeDefined();
    expect(screen.getByText('FLUX-28')).toBeDefined();
    expect(screen.getByText('FLUX-29')).toBeDefined();
    expect(screen.getByText('ML')).toBeDefined();
    expect(screen.getByText('research')).toBeDefined();
    expect(screen.getByText('· High')).toBeDefined();
  });

  it('displays progressive present-tense label and spinner while calling', () => {
    const runningTool: ToolPartData = {
      type: 'tool',
      toolCallId: 'call-run',
      toolName: 'search_pages',
      status: 'calling',
      input: { query: 'quantum electrodynamics' },
    };

    render(<ToolTraceGroup items={[runningTool]} isStreaming={true} />);

    expect(screen.getByLabelText('Executing')).toBeDefined();
    expect(screen.getByText('Searching pages')).toBeDefined();
    expect(screen.getByText('· quantum electrodynamics')).toBeDefined();
  });

  it('renders error message when tool execution failed', () => {
    const errorTool: ToolPartData = {
      type: 'tool',
      toolCallId: 'call-err',
      toolName: 'lint_pages',
      status: 'error',
      input: { file_path: 'main.tex' },
      error: 'LaTeX syntax error at line 42: unclosed delimiter',
    };

    render(<ToolPart part={errorTool} />);

    expect(screen.getByLabelText('Failed')).toBeDefined();
    expect(
      screen.getByText('LaTeX syntax error at line 42: unclosed delimiter'),
    ).toBeDefined();
  });

  it('renders activity label during streaming handoff with no tool items', () => {
    const handoff: TracePartData = {
      type: 'agent-handoff',
      to: 'library_agent',
      status: 'calling',
    };

    render(<ToolTraceGroup items={[handoff]} isStreaming={true} />);
    expect(screen.getByText('Searching library…')).toBeDefined();
  });
});
