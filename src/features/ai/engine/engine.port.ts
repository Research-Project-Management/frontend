import type { TurnContext, TurnMode } from '../types/context';
import type { FluxMessage, HitlDecision, HitlInterrupt } from '../types/message';
import type { ThreadStatus } from '../types/session';
import type { SpaceType } from '@/shared/types/space.types';

export interface ThreadSnapshot {
  readonly threadKey: string;
  readonly chatId: string | null;
  readonly title: string;
  readonly status: ThreadStatus;
  readonly isStreaming: boolean;
  readonly isLoadingHistory: boolean;
  readonly messages: readonly FluxMessage[];
  readonly activeAgent: string | null;
  readonly pendingInterrupts: readonly HitlInterrupt[];
  readonly error: Error | null;
  readonly mode: TurnMode;
  readonly spaceId: string | null;
  readonly spaceType: SpaceType;
  readonly documentIds: readonly string[];
}

export interface ThreadEngineCallbacks {
  onChatCreated?: (chatId: string, title?: string) => void;
  onTurnSettled?: (chatId: string | null, spaceId: string | null) => void;
}

export interface ThreadEngineInit {
  threadKey: string;
  chatId?: string | null;
  spaceId?: string | null;
  spaceType: SpaceType;
  mode?: TurnMode;
  documentIds?: string[];
  callbacks?: ThreadEngineCallbacks;
}

export interface ThreadEngine {
  getSnapshot(): ThreadSnapshot;
  subscribe(listener: () => void): () => void;
  send(text: string, context?: TurnContext): Promise<void>;
  resume(decision: HitlDecision | HitlDecision[]): Promise<void>;
  attach(chatId: string, opts?: { spaceId?: string | null; afterSeq?: number }): Promise<void>;
  reattachIfRunning(chatId: string, spaceId?: string | null): Promise<boolean>;
  stop(): Promise<void>;
  retry(): Promise<void>;
  clearError(): void;
  reset(options?: { keepMeta?: boolean }): void;
  setLoadingHistory(loading: boolean): void;
  setMeta(meta: {
    chatId?: string | null;
    title?: string;
    spaceId?: string | null;
    spaceType?: SpaceType;
    mode?: TurnMode;
    documentIds?: string[];
    callbacks?: ThreadEngineCallbacks;
  }): void;
  hydrateMessages(
    messages: FluxMessage[],
    meta?: {
      chatId?: string | null;
      title?: string;
      spaceId?: string | null;
      spaceType?: SpaceType;
      documentIds?: string[];
    },
  ): void;
  rebindKey(newKey: string): void;
  dispose(): Promise<void>;
}
