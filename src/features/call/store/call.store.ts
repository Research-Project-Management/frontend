import { create } from 'zustand';
import type {
  ActiveCallState,
  CallViewMode,
  NetworkQuality,
  RemotePeerMedia,
  UiCallPhase,
} from '../types/call.types';

export interface LocalMediaConfig {
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
  audioInputId: string | null;
  videoInputId: string | null;
  audioOutputId: string | null;
}

interface CallStoreState {
  phase: UiCallPhase;
  viewMode: CallViewMode;
  activeCall: ActiveCallState | null;
  incomingCall: ActiveCallState | null;
  activeInAnotherTab: { callId: string; conversationName: string } | null;
  huddlesByConversation: Record<string, ActiveCallState>;

  localMedia: LocalMediaConfig;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  localSpeaking: boolean;
  remotePeers: Record<string, RemotePeerMedia>;
  networkQuality: NetworkQuality;
  connectedAtMs: number | null;
  errorMessage: string | null;

  setPhase: (phase: UiCallPhase) => void;
  setViewMode: (mode: CallViewMode) => void;
  setActiveCall: (call: ActiveCallState | null) => void;
  setIncomingCall: (call: ActiveCallState | null) => void;
  setActiveInAnotherTab: (
    info: { callId: string; conversationName: string } | null,
  ) => void;
  setHuddlesSnapshot: (huddles: ActiveCallState[]) => void;
  upsertHuddle: (
    conversationId: string,
    active: boolean,
    state: ActiveCallState | null,
  ) => void;
  setLocalMedia: (patch: Partial<LocalMediaConfig>) => void;
  setLocalStream: (stream: MediaStream | null) => void;
  setScreenStream: (stream: MediaStream | null) => void;
  setLocalSpeaking: (speaking: boolean) => void;
  upsertRemotePeer: (
    userId: string,
    patch: Partial<RemotePeerMedia>,
  ) => void;
  removeRemotePeer: (userId: string) => void;
  setNetworkQuality: (quality: NetworkQuality) => void;
  setConnectedAtMs: (ts: number | null) => void;
  setErrorMessage: (msg: string | null) => void;
  resetActiveCallState: () => void;
}

const DEFAULT_LOCAL_MEDIA: LocalMediaConfig = {
  micEnabled: true,
  camEnabled: false,
  screenSharing: false,
  audioInputId: null,
  videoInputId: null,
  audioOutputId: null,
};

export const useCallStore = create<CallStoreState>((set) => ({
  phase: 'idle',
  viewMode: 'overlay',
  activeCall: null,
  incomingCall: null,
  activeInAnotherTab: null,
  huddlesByConversation: {},

  localMedia: { ...DEFAULT_LOCAL_MEDIA },
  localStream: null,
  screenStream: null,
  localSpeaking: false,
  remotePeers: {},
  networkQuality: 'unknown',
  connectedAtMs: null,
  errorMessage: null,

  setPhase: (phase) => set({ phase }),
  setViewMode: (viewMode) => set({ viewMode }),
  setActiveCall: (activeCall) => set({ activeCall }),
  setIncomingCall: (incomingCall) => set({ incomingCall }),
  setActiveInAnotherTab: (activeInAnotherTab) => set({ activeInAnotherTab }),

  setHuddlesSnapshot: (huddles) =>
    set(() => {
      const next: Record<string, ActiveCallState> = {};
      for (const h of huddles) {
        next[h.conversationId] = h;
      }
      return { huddlesByConversation: next };
    }),

  upsertHuddle: (conversationId, active, state) =>
    set((prev) => {
      const next = { ...prev.huddlesByConversation };
      if (!active || !state) {
        delete next[conversationId];
      } else {
        next[conversationId] = state;
      }
      return { huddlesByConversation: next };
    }),

  setLocalMedia: (patch) =>
    set((prev) => ({
      localMedia: { ...prev.localMedia, ...patch },
    })),

  setLocalStream: (localStream) => set({ localStream }),
  setScreenStream: (screenStream) => set({ screenStream }),
  setLocalSpeaking: (localSpeaking) => set({ localSpeaking }),

  upsertRemotePeer: (userId, patch) =>
    set((prev) => {
      const existing: RemotePeerMedia = prev.remotePeers[userId] ?? {
        userId,
        stream: null,
        screenStream: null,
        micEnabled: true,
        camEnabled: false,
        screenSharing: false,
        speaking: false,
      };
      return {
        remotePeers: {
          ...prev.remotePeers,
          [userId]: { ...existing, ...patch },
        },
      };
    }),

  removeRemotePeer: (userId) =>
    set((prev) => {
      const next = { ...prev.remotePeers };
      delete next[userId];
      return { remotePeers: next };
    }),

  setNetworkQuality: (networkQuality) => set({ networkQuality }),
  setConnectedAtMs: (connectedAtMs) => set({ connectedAtMs }),
  setErrorMessage: (errorMessage) => set({ errorMessage }),

  resetActiveCallState: () =>
    set({
      phase: 'idle',
      viewMode: 'overlay',
      activeCall: null,
      localStream: null,
      screenStream: null,
      localSpeaking: false,
      remotePeers: {},
      networkQuality: 'unknown',
      connectedAtMs: null,
      localMedia: { ...DEFAULT_LOCAL_MEDIA },
    }),
}));
