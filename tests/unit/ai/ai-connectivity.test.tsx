import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as sharedApi from '@/shared/lib/api';
import { buildTurnPayload } from '@/features/ai/context/turn-payload';
import {
  createStreamTurnState,
  reduceStreamEvent,
} from '@/features/ai/engine/stream-reducer';
import { FluxHttpTransport } from '@/features/ai/transport/flux';
import { getToolMeta, TOOL_META } from '@/features/ai/ui/registry/tools';

describe('AI Cross-Repo Connectivity Extensions', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('sends mode and spaceId in buildTurnPayload and FluxHttpTransport.stream without agent options', async () => {
    const turn = buildTurnPayload({
      mode: 'chat',
      spaceId: 'sp-1',
      spaceType: 'project',
    });

    expect(turn.mode).toBe('chat');
    expect(turn.spaceId).toBe('sp-1');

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
        spaceId: 'sp-1',
        context: expect.not.objectContaining({
          plan_mode: expect.anything(),
          autonomy_level: expect.anything(),
          preset_id: expect.anything(),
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
    ];

    for (const name of expectedTools) {
      expect(TOOL_META[name]).toBeDefined();
      const meta = getToolMeta(name);
      expect(meta.doneLabel).not.toBe('Space action');
    }
  });
});
