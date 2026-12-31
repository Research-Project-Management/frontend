import { z } from 'zod';
import type {
  AgentAction,
  AIResponse,
  FluxMessageRole,
  MessageAttachment,
  ResponseWidget,
  SourceItem,
} from './message';
import type { SpaceType } from '@/shared/types/space.types';

export const messageAttachmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number().optional(),
  type: z.string().optional(),
  sourceType: z
    .enum(['library', 'upload', 'paper', 'storage'])
    .transform((v) => (v === 'storage' ? 'upload' : v))
    .optional(),
  itemId: z.string().optional(),
  fileId: z.string().optional(),
  hasPdf: z.boolean().optional(),
  indexed: z.boolean().optional(),
});

export interface StoredChatMessage {
  id?: string;
  role: FluxMessageRole;
  content: string;
  attachments?: MessageAttachment[];
  sources?: SourceItem[];
  actions?: AgentAction[];
  widgets?: ResponseWidget[];
  agent?: string;
  createdAt?: string;
  parts?: unknown[];
  response?: AIResponse;
}

export interface ChatSession {
  id: string;
  title: string;
  spaceId?: string | null;
  spaceType: SpaceType;
  projectId?: string | null;
  messageCount?: number;
  lastMessage?: string;
  updatedAt: string;
  createdAt?: string;
}

export interface ChatSessionDetail extends ChatSession {
  messages: StoredChatMessage[];
  documentIds: string[];
}

export interface DocumentItem {
  id: string;
  file_id?: string;
  title: string;
  chunk_count: number;
  tags: string[];
  type?: string;
  size?: number;
  status?: string;
  kb_indexed?: boolean;
  kind?: 'document' | 'image';
  created_at?: string;
  user_id?: string;
  chat_id?: string;
}

export interface KnowledgeQuotaSummary {
  spaceId: string;
  scope: 'personal' | 'project';
  storageUsedBytes: number;
  storageMaxBytes: number;
  storageUsagePercent: number;
  kbDocsUsed: number;
  kbDocsMax: number;
  kbChunksUsed: number;
  kbChunksMax: number;
  kbVectorRamUsedBytes: number;
  kbVectorRamMaxBytes: number;
  kbUsagePercent: number;
  maxSingleUploadBytes: number;
  maxChatSessionFiles: number;
  maxActiveTurnFiles: number;
}

export type KnownAgentId =
  | 'rag_agent'
  | 'web_search_agent'
  | 'library_agent'
  | 'editor_agent'
  | 'project_agent'
  | 'experiment_agent'
  | 'direct';

export type ThreadStatus =
  | 'idle'
  | 'streaming'
  | 'waiting_approval'
  | 'cancelling'
  | 'error';
