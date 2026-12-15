import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as sharedApi from '@/shared/lib/api';
import { buildTurnPayload } from '@/features/ai/context/turn-payload';
import {
  createStreamTurnState,
  reduceStreamEvent,
} from '@/features/ai/engine/stream-reducer';
import { FluxHttpTransport } from '@/features/ai/transport/flux';
import { refreshMcpServer } from '@/features/ai/transport/mcp';
import { getToolMeta, TOOL_META } from '@/features/ai/ui/registry/tools';

describe('AI Cross-Repo Connectivity Extensions', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('includes planMode, autonomyLevel, and presetId in buildTurnPayload and FluxHttpTransport.stream', async () => {
    const turn = buildTurnPayload({
      mode: 'chat',
      spaceId: 'sp-1',
      planMode: true,
      autonomyLevel: 'autonomous',
      presetId: 'peer-reviewer',
    });

    expect(turn.planMode).toBe(true);
    expect(turn.autonomyLevel).toBe('autonomous');
    expect(turn.presetId).toBe('peer-reviewer');

    const streamBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"type":"done"}\n\n'));
        controller.close();
      },
    });
    const rawFetchSpy = vi
      .spyOn(sharedApi, 'apiRawFetch')
      .mockResolvedValue(new Response(streamBody, { status: 200 }));

    const transport = new FluxHttpTransport();
    await transport.stream({
      messages: [{ role: 'user', content: 'Review draft' }],
      context: turn,
    });

    expect(rawFetchSpy).toHaveBeenCalledWith(
      '/api/v1/ai/chat',
      'POST',
      expect.objectContaining({
        context: expect.objectContaining({
          plan_mode: true,
          autonomy_level: 'autonomous',
          preset_id: 'peer-reviewer',
        }),
      }),
      expect.any(Object),
    );
  });

  it('captures traceId on FluxMessage when meta SSE event carries traceId', () => {
    let state = createStreamTurnState('msg-trace');
    state = reduceStreamEvent(state, {
      type: 'meta',
      traceId: 'tr-live-99',
      agent: 'experiment_agent',
    });

    expect(state.message.traceId).toBe('tr-live-99');
    expect(state.message.agent).toBe('experiment_agent');
  });

  it('resolves newly added AI tools in TOOL_META without falling back to Space action', () => {
    const expectedTools = [
      'insert_results_table',
      'compare_items',
      'add_papers',
      'get_project_activity',
      'get_member_contributions',
      'get_weekly_report',
      'list_milestones',
      'create_milestone',
      'update_milestone',
      'link_milestone_work_items',
      'list_work_item_relations',
      'add_work_item_relation',
      'remove_work_item_relation',
      'list_project_states',
      'list_status_updates',
      'create_status_update',
      'read_spill',
      'remember_preference',
      'load_skill',
      'list_space_mcp_tools',
      'call_space_mcp_tool',
    ];

    for (const name of expectedTools) {
      expect(TOOL_META[name]).toBeDefined();
      const meta = getToolMeta(name);
      expect(meta.doneLabel).not.toBe('Space action');
    }
  });

  it('calls POST /api/v1/ai/mcp/:slug/refresh and normalizes McpServerInfo', async () => {
    const postSpy = vi.spyOn(sharedApi, 'apiPost').mockResolvedValueOnce({
      slug: 'zotero',
      url: 'https://mcp.example.com',
      tool_loading: 'on_demand',
      enabled: true,
      tool_count: 5,
    });

    const server = await refreshMcpServer('zotero', 'sp-proj');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/ai/mcp/zotero/refresh?spaceId=sp-proj',
      {},
    );
    expect(server).toEqual({
      slug: 'zotero',
      url: 'https://mcp.example.com',
      toolLoading: 'on_demand',
      enabled: true,
      toolCount: 5,
    });
  });
});
