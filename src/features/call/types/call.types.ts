export type CallType = 'audio' | 'video';
export type CallMode = 'direct' | 'huddle';
export type CallSessionStatus =
  | 'ringing'
  | 'active'
  | 'ended'
  | 'missed'
  | 'declined'
  | 'busy'
  | 'failed';

export type UiCallPhase =
  | 'idle'
  | 'initiating'
  | 'ringing_outgoing'
  | 'ringing_incoming'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export type CallViewMode = 'overlay' | 'pip';
export type NetworkQuality = 'good' | 'fair' | 'poor' | 'unknown';

export interface CallParticipantProfile {
  userId: string;
  name: string;
  avatar: string | null;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
  joinedAt: string;
}

export interface ActiveCallState {
  callId: string;
  conversationId: string;
  conversationName: string;
  conversationType: 'direct' | 'group' | 'project_channel';
  initiatorId: string;
  callType: CallType;
  mode: CallMode;
  status: CallSessionStatus;
  startedAt: string;
  answeredAt: string | null;
  participants: CallParticipantProfile[];
}

export interface SignalPayload {
  sdp?: string;
  type?: RTCSdpType;
  candidate?: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  streamKind?: 'camera' | 'screen';
}

export interface CallSignalEvent {
  callId: string;
  fromUserId: string;
  signalType: 'offer' | 'answer' | 'ice-candidate';
  payload: SignalPayload;
}

export interface RemotePeerMedia {
  userId: string;
  stream: MediaStream | null;
  screenStream: MediaStream | null;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
  speaking: boolean;
}

export interface CallLogAttachmentMeta {
  type: 'call';
  callId: string;
  callType: CallType;
  mode: CallMode;
  status: CallSessionStatus;
  durationSeconds: number;
  endReason?: string;
}
