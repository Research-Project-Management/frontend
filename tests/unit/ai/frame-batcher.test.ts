import { describe, expect, it, vi } from 'vitest';
import {
  createFrameBatcher,
  normalizeStreamError,
  type FrameScheduler,
} from '@/features/ai/engine/frame-batcher';
import { createFluxThreadEngine } from '@/features/ai/engine/flux-engine';
import type { AiTransportPort } from '@/features/ai/transport/transport.port';
import type { AiStreamEvent } from '@/features/ai/types/event';

function createManualScheduler(): {
  scheduler: FrameScheduler;
  tick: () => void;
  pendingCount: () => number;
} {
  let nextId = 1;
  const callbacks = new Map<number, () => void>();
  return {
    scheduler: {
      request(cb) {
        const id = nextId++;
        callbacks.set(id, cb);
        return id;
      },
      cancel(id) {
        callbacks.delete(id);
      },
    },
    tick() {
      const entries = Array.from(callbacks.entries());
      callbacks.clear();
      for (const [, cb] of entries) cb();
    },
    pendingCount: () => callbacks.size,
  };
}

describe('createFrameBatcher', () => {
  it('coalesces multiple schedules within one frame into a single callback', () => {
    const { scheduler, tick, pendingCount } = createManualScheduler();
    const batcher = createFrameBatcher(scheduler);
    const seen: number[] = [];

    batcher.schedule(() => seen.push(1));
    batcher.schedule(() => seen.push(2));
    batcher.schedule(() => seen.push(3));

    expect(pendingCount()).toBe(1);
    expect(seen).toEqual([]);

    tick();
    expect(seen).toEqual([3]);
    expect(pendingCount()).toBe(0);
  });

  it('cancels pending frame when flushed or cancelled', () => {
    const { scheduler, tick, pendingCount } = createManualScheduler();
    const batcher = createFrameBatcher(scheduler);
    const fn = vi.fn();

    batcher.schedule(fn);
    batcher.flush();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(pendingCount()).toBe(0);

    batcher.schedule(fn);
    batcher.cancel();
    tick();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('normalizeStreamError', () => {
  it('rewrites 409 thread_busy errors into a concise user message', () => {
    const err = normalizeStreamError(new Error('HTTP 409: thread_busy'));
    expect(err.message).toMatch(/Another response is already running/i);
  });

  it('preserves unrelated errors unchanged', () => {
    const original = new Error('Network offline');
    expect(normalizeStreamError(original)).toBe(original);
  });
});

describe('FluxThreadEngine RAF batching and 409 handling', () => {
  it('batches high-frequency text-delta notifications per animation frame', async () => {
    const { scheduler } = createManualScheduler();
    const batcher = createFrameBatcher(scheduler);

    async function* events(): AsyncGenerator<AiStreamEvent> {
      for (const delta of ['a', 'b', 'c', 'd', 'e']) {
        yield { type: 'text-delta', delta };
      }
      yield { type: 'done' };
    }

    const transport: AiTransportPort = {
      stream: vi.fn().mockResolvedValue({ events: events() }),
      resume: vi.fn(),
      cancel: vi.fn().mockResolvedValue(undefined),
    };

    const engine = createFluxThreadEngine({ threadKey: 't1', chatId: 'c1' }, transport, batcher);
    const notifySpy = vi.fn();
    engine.subscribe(notifySpy);

    await engine.send('hello');

    // 5 text-deltas coalesced instead of triggering 5 separate mid-stream publishes
    expect(notifySpy.mock.calls.length).toBeLessThanOrEqual(4);
    const assistant = engine.getSnapshot().messages.find((m) => m.role === 'assistant');
    expect(assistant?.content).toBe('abcde');
  });

  it('surfaces normalized message on 409 thread_busy transport failure', async () => {
    const transport: AiTransportPort = {
      stream: vi.fn().mockRejectedValue(new Error('409 thread_busy')),
      resume: vi.fn(),
      cancel: vi.fn().mockResolvedValue(undefined),
    };

    const engine = createFluxThreadEngine({ threadKey: 't2', chatId: 'c2' }, transport);
    await engine.send('concurrent message');

    expect(engine.getSnapshot().status).toBe('error');
    expect(engine.getSnapshot().error?.message).toMatch(/Another response is already running/i);
  });

  it('matches concurrent same-name tools by callId and resumes via follow(afterSeq) on mid-stream drop', async () => {
    async function* firstPart(): AsyncGenerator<AiStreamEvent> {
      yield { type: 'tool-start', tool: 'search', callId: 'call_a', seq: 1 };
      yield { type: 'tool-start', tool: 'search', callId: 'call_b', seq: 2 };
      yield { type: 'tool-end', tool: 'search', callId: 'call_b', status: 'done', seq: 3 };
      yield { type: 'text-delta', delta: 'part1-', seq: 4 };
      throw new Error('network reset');
    }

    async function* resumedPart(): AsyncGenerator<AiStreamEvent> {
      yield { type: 'tool-end', tool: 'search', callId: 'call_a', status: 'error', error: 'timeout', seq: 5 };
      yield { type: 'text-delta', delta: 'part2', seq: 6 };
      yield { type: 'done' };
    }

    const followSpy = vi.fn().mockResolvedValue({ events: resumedPart() });
    const transport: AiTransportPort = {
      stream: vi.fn().mockResolvedValue({ chatIdHeader: 'c-resume', events: firstPart() }),
      resume: vi.fn(),
      follow: followSpy,
      cancel: vi.fn().mockResolvedValue(undefined),
    };

    const engine = createFluxThreadEngine({ threadKey: 't-resume', chatId: 'c-resume' }, transport);
    await engine.send('run parallel search');

    expect(followSpy).toHaveBeenCalledTimes(1);
    expect(followSpy).toHaveBeenCalledWith(
      expect.objectContaining({ chatId: 'c-resume', afterSeq: 4 }),
    );
    const assistant = engine.getSnapshot().messages.find((m) => m.role === 'assistant');
    expect(assistant?.content).toBe('part1-part2');
    const toolParts = (assistant?.parts ?? []).filter((p) => p.type === 'tool');
    expect(toolParts).toHaveLength(2);
    expect(toolParts[0]).toMatchObject({ toolCallId: 'call_a', status: 'error', error: 'timeout' });
    expect(toolParts[1]).toMatchObject({ toolCallId: 'call_b', status: 'done' });
  });
});
