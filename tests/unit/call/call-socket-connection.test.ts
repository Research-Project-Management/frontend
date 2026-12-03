import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitForCallSocketConnection } from '@/features/call/realtime/call-socket-bindings';

afterEach(() => {
  vi.useRealTimers();
});

describe('waitForCallSocketConnection', () => {
  it('starts a disconnected socket and resolves after it connects', async () => {
    const listeners = new Map<string, (...args: unknown[]) => void>();
    const socket = {
      connected: false,
      active: false,
      connect: vi.fn(),
      on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        listeners.set(event, handler);
      }),
      off: vi.fn(),
    };

    const connection = waitForCallSocketConnection(socket as never);

    expect(socket.connect).toHaveBeenCalledOnce();
    socket.connected = true;
    listeners.get('connect')?.();

    await expect(connection).resolves.toBeUndefined();
    expect(socket.off).toHaveBeenCalledWith('connect', expect.any(Function));
  });

  it('rejects if the socket does not connect before the timeout', async () => {
    vi.useFakeTimers();
    const socket = {
      connected: false,
      active: true,
      connect: vi.fn(),
      on: vi.fn(),
      off: vi.fn(),
    };

    const connection = waitForCallSocketConnection(socket as never);
    const result = expect(connection).rejects.toThrow(
      'Call connection timed out. Please try again.',
    );
    await vi.advanceTimersByTimeAsync(15_000);

    await result;
    expect(socket.off).toHaveBeenCalledWith('connect', expect.any(Function));
  });
});
