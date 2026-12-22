import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { YjsSocketIOProvider } from '@/features/editor/sdk/realtime/provider';
import { socketPool } from '@/shared/realtime/socket-pool';

type Listener = (...args: unknown[]) => void;

class MockSocket {
  public connected = false;
  public disconnected = true;
  public readonly emit = vi.fn();
  public readonly disconnect = vi.fn(() => {
    this.connected = false;
    this.disconnected = true;
    return this;
  });
  public readonly io = { on: vi.fn(), off: vi.fn() };
  private readonly listeners = new Map<string, Set<Listener>>();

  public on(event: string, listener: Listener): this {
    const handlers = this.listeners.get(event) ?? new Set<Listener>();
    handlers.add(listener);
    this.listeners.set(event, handlers);
    return this;
  }

  public off(event: string, listener?: Listener): this {
    if (!listener) this.listeners.delete(event);
    else this.listeners.get(event)?.delete(listener);
    return this;
  }

  public connect(): this {
    this.connected = true;
    this.disconnected = false;
    return this;
  }

  public removeAllListeners(): this {
    this.listeners.clear();
    return this;
  }

  public trigger(event: string, ...args: unknown[]): void {
    for (const listener of Array.from(this.listeners.get(event) ?? [])) listener(...args);
  }
}

const { ioMock, sockets } = vi.hoisted(() => ({
  ioMock: vi.fn(),
  sockets: [] as MockSocket[],
}));

vi.mock('socket.io-client', () => ({
  io: (...args: unknown[]) => {
    const socket = new MockSocket();
    sockets.push(socket);
    ioMock(...args);
    return socket;
  },
}));

vi.mock('@/shared/lib/api', () => ({
  getAuthToken: vi.fn(() => 'test-token'),
  getRealtimeBaseUrl: vi.fn(() => 'http://127.0.0.1:18314'),
}));

describe('Editor realtime socket pooling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    socketPool.disconnectAll();
    ioMock.mockClear();
    sockets.length = 0;
  });

  afterEach(() => {
    socketPool.disconnectAll();
    vi.useRealTimers();
  });

  it('shares one pages socket and isolates provider cleanup', () => {
    const firstDoc = new Y.Doc();
    const secondDoc = new Y.Doc();
    const first = new YjsSocketIOProvider('space-1', 'page-1', firstDoc, {
      user: { id: 'user-1', name: 'Researcher' },
      enableCrossTabSync: false,
    });
    const second = new YjsSocketIOProvider('space-1', 'page-2', secondDoc, {
      user: { id: 'user-1', name: 'Researcher' },
      enableCrossTabSync: false,
    });
    const socket = sockets[0];

    expect(ioMock).toHaveBeenCalledOnce();
    expect(socketPool.size).toBe(1);

    first.destroy();
    vi.advanceTimersByTime(1_500);
    expect(socket.disconnect).not.toHaveBeenCalled();

    socket.trigger('doc:user-joined', {
      docId: 'page-2', socketId: 'peer-1', userId: 'peer-user',
      name: 'Peer', color: '#10B981', role: 'author',
    });
    expect(second.getCollaborators()).toHaveLength(1);

    second.destroy();
    vi.advanceTimersByTime(1_500);
    expect(socket.disconnect).toHaveBeenCalledOnce();

    firstDoc.destroy();
    secondDoc.destroy();
  });
});
