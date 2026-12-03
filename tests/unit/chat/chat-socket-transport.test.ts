import { describe, expect, it, vi } from 'vitest';
import {
  sendChatSocketMessage,
  sendChatSocketReaction,
} from '@/features/chat/realtime/socket-transport';
import { CHAT_SOCKET_EVENTS } from '@/features/chat/realtime/room-manager';
import type { ChatMessage } from '@/features/chat/types/chat.types';

function createSocket(acknowledgement: unknown) {
  return {
    connected: true,
    active: true,
    connect: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    timeout: vi.fn().mockReturnThis(),
    emitWithAck: vi.fn().mockResolvedValue(acknowledgement),
  };
}

describe('chat socket transport', () => {
  it('sends messages over Socket.IO and resolves with the persisted message', async () => {
    const message: ChatMessage = {
      id: 'message-1',
      conversationId: 'conversation-1',
      senderId: 'user-1',
      type: 'text',
      content: 'hello',
      createdAt: '2026-12-03T06:00:00.000Z',
      updatedAt: '2026-12-03T06:00:00.000Z',
    };
    const socket = createSocket({ success: true, message });

    await expect(
      sendChatSocketMessage(socket as never, 'conversation-1', {
        content: 'hello',
      }),
    ).resolves.toEqual(message);

    expect(socket.emitWithAck).toHaveBeenCalledWith(
      CHAT_SOCKET_EVENTS.MESSAGE_SEND,
      { conversationId: 'conversation-1', dto: { content: 'hello' } },
    );
  });

  it('surfaces server-rejected message sends', async () => {
    const socket = createSocket({
      success: false,
      error: 'You are not a member of this conversation.',
    });

    await expect(
      sendChatSocketMessage(socket as never, 'conversation-1', {
        content: 'hello',
      }),
    ).rejects.toThrow('You are not a member of this conversation.');
  });

  it('sends reactions over Socket.IO and waits for server acknowledgement', async () => {
    const socket = createSocket({ success: true });

    await expect(
      sendChatSocketReaction(socket as never, 'message-1', '👍'),
    ).resolves.toBeUndefined();

    expect(socket.emitWithAck).toHaveBeenCalledWith(
      CHAT_SOCKET_EVENTS.MESSAGE_REACTION,
      { messageId: 'message-1', emoji: '👍', action: 'add' },
    );
  });
});
