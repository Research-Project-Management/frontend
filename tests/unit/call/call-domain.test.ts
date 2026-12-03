import { describe, it, expect, beforeEach } from 'vitest';
import {
  classifyNetworkQuality,
  describeMediaPermissionError,
  formatCallTimer,
  isPolitePeer,
  shouldIgnoreIncomingOffer,
} from '@/features/call/domain/call-glare.domain';
import { useCallStore } from '@/features/call/store/call.store';

describe('Frontend Call Domain & Store Unit Tests', () => {
  beforeEach(() => {
    useCallStore.getState().resetActiveCallState();
    useCallStore.getState().setIncomingCall(null);
    useCallStore.getState().setHuddlesSnapshot([]);
  });

  describe('call-glare.domain', () => {
    it('determines polite peer consistently across both peers', () => {
      expect(isPolitePeer('user-a', 'user-b')).toBe(true);
      expect(isPolitePeer('user-b', 'user-a')).toBe(false);
    });

    it('ignores colliding offers only for impolite peer', () => {
      expect(
        shouldIgnoreIncomingOffer({
          isPolite: false,
          makingOffer: true,
          signalingState: 'have-local-offer',
        }),
      ).toBe(true);
      expect(
        shouldIgnoreIncomingOffer({
          isPolite: true,
          makingOffer: true,
          signalingState: 'have-local-offer',
        }),
      ).toBe(false);
    });

    it('formats call timer durations with hours when >= 3600s', () => {
      expect(formatCallTimer(0)).toBe('00:00');
      expect(formatCallTimer(75)).toBe('01:15');
      expect(formatCallTimer(3661)).toBe('1:01:01');
    });

    it('classifies network quality from RTT and packet loss', () => {
      expect(classifyNetworkQuality(null, null)).toBe('unknown');
      expect(classifyNetworkQuality(45, 0.2)).toBe('good');
      expect(classifyNetworkQuality(220, 3)).toBe('fair');
      expect(classifyNetworkQuality(500, 10)).toBe('poor');
    });

    it('formats friendly media permission error messages', () => {
      const denied = new DOMException('Denied', 'NotAllowedError');
      expect(describeMediaPermissionError(denied)).toContain('permission was denied');
    });
  });

  describe('useCallStore', () => {
    it('tracks active huddles and resets call state cleanly', () => {
      useCallStore.getState().upsertHuddle('conv-1', true, {
        callId: 'call-1',
        conversationId: 'conv-1',
        conversationName: '#general',
        conversationType: 'project_channel',
        initiatorId: 'user-1',
        callType: 'audio',
        mode: 'huddle',
        status: 'active',
        startedAt: '2026-12-03T08:00:00.000Z',
        answeredAt: '2026-12-03T08:00:00.000Z',
        participants: [],
      });

      expect(useCallStore.getState().huddlesByConversation['conv-1']?.callId).toBe('call-1');

      useCallStore.getState().upsertHuddle('conv-1', false, null);
      expect(useCallStore.getState().huddlesByConversation['conv-1']).toBeUndefined();
    });
  });
});
