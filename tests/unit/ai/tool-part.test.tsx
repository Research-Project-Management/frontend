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

  it('flattens single tool calls without redundant "1 step" accordion header', () => {
    const items: TracePartData[] = [singleToolDone];
    render(<ToolTraceGroup items={items} />);

    // Should NOT have an accordion button with "1 step"
    expect(screen.queryByText(/1 step/i)).toBeNull();

    // Directly shows the tool label and context
    expect(screen.getByText('Proposing Edit')).toBeDefined();
    expect(
      screen.getByText(
        '· Remove placeholder abstract section and update introduction',
      ),
    ).toBeDefined();

    // Status icon indicates completion
    expect(screen.getByLabelText('Completed')).toBeDefined();
  });

  it('toggles inspector details and copies payload in single tool view', () => {
    // Mock navigator.clipboard
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    render(<ToolPart part={singleToolDone} />);

    // By default, inspector JSON is hidden
    expect(screen.queryByText('Call: propose_edit')).toBeNull();

    // Click Details button
    const detailsBtn = screen.getByRole('button', { name: /details/i });
    fireEvent.click(detailsBtn);

    // Inspector should now be visible
    expect(screen.getByText('Call: propose_edit')).toBeDefined();
    expect(screen.getByText('Input:')).toBeDefined();
    expect(screen.getByText('Output:')).toBeDefined();
    expect(screen.getAllByText(/Remove placeholder abstract section/)).toHaveLength(2);

    // Click Copy JSON
    const copyBtn = screen.getByRole('button', { name: /copy json/i });
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const copiedPayload = JSON.parse(writeTextMock.mock.calls[0][0]);
    expect(copiedPayload.tool).toBe('propose_edit');
    expect(copiedPayload.status).toBe('done');
    expect(copiedPayload.output.patch_count).toBe(1);

    // Click Hide
    const hideBtn = screen.getByRole('button', { name: /hide/i });
    fireEvent.click(hideBtn);
    expect(screen.queryByText('Call: propose_edit')).toBeNull();
  });

  it('renders accordion summary when there are multiple tool calls', () => {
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

    // Shows multi-step summary button
    const summaryBtn = screen.getByRole('button', {
      name: /2 steps completed/i,
    });
    expect(summaryBtn).toBeDefined();

    // Expanded by default or collapsed when finished
    // Both steps become visible when expanded
    fireEvent.click(summaryBtn);
    expect(screen.getByText('Listing Files')).toBeDefined();
    expect(screen.getByText('Proposing Edit')).toBeDefined();
  });

  it('displays executing spinner when tool is in calling state', () => {
    const runningTool: ToolPartData = {
      type: 'tool',
      toolCallId: 'call-run',
      toolName: 'search_pages',
      status: 'calling',
      input: { query: 'quantum electrodynamics' },
    };

    render(<ToolTraceGroup items={[runningTool]} isStreaming={true} />);

    expect(screen.getByLabelText('Executing')).toBeDefined();
    expect(screen.getByText('Searching Pages')).toBeDefined();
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
      screen.getByText(
        'LaTeX syntax error at line 42: unclosed delimiter',
      ),
    ).toBeDefined();
  });

  it('renders activity label during streaming handoff with no tool items', () => {
    const handoff: TracePartData = {
      type: 'agent-handoff',
      from: 'orchestrator',
      to: 'library_agent',
      reason: 'search publications',
      status: 'calling',
    };

    render(<ToolTraceGroup items={[handoff]} isStreaming={true} />);
    expect(screen.getByText('Searching library…')).toBeDefined();
  });
});
