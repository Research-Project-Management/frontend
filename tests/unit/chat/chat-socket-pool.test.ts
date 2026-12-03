import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  acquireChatSocket,
  disconnectChatSocketImmediately,
  releaseChatSocket,
} from '@/features/chat/realtime/room-manager';

const { mockIo, mockSocket } = vi.hoisted(() => {
  const socket = {
    connected: false,
    disconnected: false,
    on: vi.fn().mockReturnThis(),
    off: vi.fn().mockReturnThis(),
    removeAllListeners: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    connect: vi.fn(),
    io: { on: vi.fn() },
  };
  return { mockIo: vi.fn(() => socket), mockSocket: socket };
});

vi.mock('socket.io-client', () => ({ io: mockIo }));
vi.mock('@/shared/lib/api', () => ({
  getAuthToken: vi.fn(() => 'test-token'),
  getRealtimeBaseUrl: vi.fn(() => 'http://127.0.0.1:18314'),
}));

describe('chat socket pool lifecycle', () => {
  beforeEach(() => {
    disconnectChatSocketImmediately();
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    disconnectChatSocketImmediately();
    vi.useRealTimers();
  });

  it('keeps the socket alive for the shared pool grace period after chat releases it', () => {
    acquireChatSocket('user-1');
    releaseChatSocket('user-1');

    vi.advanceTimersByTime(1_499);
    expect(mockSocket.disconnect).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(mockSocket.disconnect).toHaveBeenCalledOnce();
  });
});
