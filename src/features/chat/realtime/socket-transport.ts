import type { Socket } from 'socket.io-client';
import type {
  ChatMessage,
  MessageType,
  SendChatMessageInput,
} from '../types/chat.types';
import { CHAT_SOCKET_EVENTS } from './room-manager';

const SOCKET_CONNECT_TIMEOUT_MS = 15_000;
const SOCKET_ACK_TIMEOUT_MS = 15_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isMessageType(value: unknown): value is MessageType {
  return (
    value === 'text' ||
    value === 'image' ||
    value === 'file' ||
    value === 'system' ||
    value === 'call'
  );
}

function isChatMessage(value: unknown): value is ChatMessage {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.conversationId === 'string' &&
    typeof value.senderId === 'string' &&
    isMessageType(value.type) &&
    typeof value.content === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

function getAcknowledgementError(
  response: unknown,
  fallbackMessage: string,
): Error {
  if (isRecord(response) && typeof response.error === 'string') {
    return new Error(response.error);
  }
  return new Error(fallbackMessage);
}

function waitForSocketConnection(socket: Socket): Promise<void> {
  if (socket.connected) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const handleConnect = () => {
      clearTimeout(timeout);
      socket.off('connect', handleConnect);
      resolve();
    };
    const timeout = setTimeout(() => {
      socket.off('connect', handleConnect);
      reject(new Error('Chat connection timed out. Please try again.'));
    }, SOCKET_CONNECT_TIMEOUT_MS);

    socket.on('connect', handleConnect);
    if (!socket.active) socket.connect();
    if (socket.connected) handleConnect();
  });
}

async function emitAcknowledgedEvent(
  socket: Socket,
  event: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  await waitForSocketConnection(socket);

  const response: unknown = await socket
    .timeout(SOCKET_ACK_TIMEOUT_MS)
    .emitWithAck(event, payload);

  if (!isRecord(response) || response.success !== true) {
    throw getAcknowledgementError(response, 'Chat request was rejected.');
  }

  return response;
}

export async function sendChatSocketMessage(
  socket: Socket,
  conversationId: string,
  dto: SendChatMessageInput,
): Promise<ChatMessage> {
  const response = await emitAcknowledgedEvent(
    socket,
    CHAT_SOCKET_EVENTS.MESSAGE_SEND,
    { conversationId, dto },
  );

  if (!isChatMessage(response.message)) {
    throw new Error('Chat server returned an invalid message response.');
  }
  if (response.message.conversationId !== conversationId) {
    throw new Error('Chat server acknowledged a message for another conversation.');
  }

  return response.message;
}

export async function sendChatSocketReaction(
  socket: Socket,
  messageId: string,
  emoji: string,
  action: 'add' | 'remove' = 'add',
): Promise<void> {
  await emitAcknowledgedEvent(socket, CHAT_SOCKET_EVENTS.MESSAGE_REACTION, {
    messageId,
    emoji,
    action,
  });
}
