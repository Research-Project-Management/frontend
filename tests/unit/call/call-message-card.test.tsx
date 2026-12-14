import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { fromAny } from '@total-typescript/shoehorn';
import type { ChatMessage } from '@/features/chat/types/chat.types';
import { CallMessageCard } from '@/features/call/components/CallMessageCard';

vi.mock('@/features/call/realtime/call-controller', () => ({
  callController: { initiateCall: vi.fn() },
}));

afterEach(cleanup);

function makeCallMessage(
  status: 'declined' | 'ended',
  durationSeconds: number,
): ChatMessage {
  return {
    id: 'call-message-1',
    conversationId: 'conversation-1',
    senderId: 'user-1',
    type: 'call',
    content: status === 'declined' ? 'Voice call declined' : 'Voice call',
    attachments: [
      fromAny({
        type: 'call',
        callId: 'call-1',
        callType: 'audio',
        mode: 'direct',
        status,
        durationSeconds,
      }),
    ],
    createdAt: '2026-12-03T08:49:00.000Z',
    updatedAt: '2026-12-03T08:49:00.000Z',
  };
}

describe('CallMessageCard', () => {
  it('shows the event time for declined calls that have no duration', () => {
    const message = makeCallMessage('declined', 0);
    const expectedTime = new Date(message.createdAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    render(<CallMessageCard message={message} isSelf />);

    expect(screen.getByText('Voice call declined')).toBeTruthy();
    expect(screen.getByText(expectedTime).tagName).toBe('TIME');
    expect(screen.queryByText('00:00')).toBeNull();
  });

  it('shows both the call duration and event time for completed calls', () => {
    const message = makeCallMessage('ended', 63);
    const expectedTime = new Date(message.createdAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    render(<CallMessageCard message={message} isSelf />);

    expect(screen.getByText('01:03')).toBeTruthy();
    expect(screen.getByText(expectedTime).tagName).toBe('TIME');
  });
});
