import type { AutonomyLevel, TurnContext } from '../types/context';
import type { AiStreamEvent } from '../types/event';
import type { FluxMessage } from '../types/message';

export interface StreamRequest {
  messages: Pick<FluxMessage, 'role' | 'content' | 'attachments'>[];
  context: TurnContext;
  signal?: AbortSignal;
}

export interface ResumeRequest {
  chatId: string;
  decision: unknown;
  spaceId?: string | null;
  documentIds?: string[];
  modelId?: string;
  autonomyLevel?: AutonomyLevel | null;
  signal?: AbortSignal;
}

export interface FollowRequest {
  chatId: string;
  spaceId?: string | null;
  afterSeq?: number;
  signal?: AbortSignal;
}

export interface ThreadRunState {
  chatId: string;
  spaceId: string;
  exists: boolean;
  status: 'empty' | 'idle' | 'running' | 'interrupted';
  activeRunId?: string | null;
  lastSeq?: number;
}

export interface StreamResult {
  chatIdHeader?: string | null;
  events: AsyncIterable<AiStreamEvent>;
}

export interface AiTransportPort {
  stream(request: StreamRequest): Promise<StreamResult>;
  resume(request: ResumeRequest): Promise<StreamResult>;
  follow?(request: FollowRequest): Promise<StreamResult>;
  getThreadState?(chatId: string, spaceId?: string | null): Promise<ThreadRunState>;
  cancel(chatId: string, spaceId?: string | null): Promise<void>;
}
