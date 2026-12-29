import { contractDeletePath, contractGetPath, contractPatchPath } from '@/shared/lib/contract-api';
import type { ChatSession, ChatSessionDetail } from '../types/session';
import { normalizeSpaceId } from './flux';

export async function fetchSessions(
  spaceId?: string | null,
  scope: 'all' | 'space' = 'space',
): Promise<ChatSession[]> {
  const params: Record<string, string> = {};
  const cleanSpaceId = normalizeSpaceId(spaceId);
  if (cleanSpaceId) {
    params.spaceId = cleanSpaceId;
  }
  if (scope === 'all') params.scope = 'all';

  const data = await contractGetPath('/api/v1/ai/chats', {}, { params }) as ChatSession[] | { chats?: ChatSession[] };
  return Array.isArray(data) ? data : (data?.chats ?? []);
}

export async function getSession(chatId: string): Promise<ChatSessionDetail> {
  const data = await contractGetPath('/api/v1/ai/chats/{chatId}', { chatId } as never) as ChatSessionDetail & { chat?: ChatSessionDetail };
  return data.chat ?? data;
}

export async function renameSession(
  chatId: string,
  title: string,
): Promise<ChatSession> {
  const data = await contractPatchPath('/api/v1/ai/chats/{chatId}', { chatId } as never, { title } as never) as ChatSession & { chat?: ChatSession };
  return data.chat ?? data;
}

export async function deleteSession(chatId: string): Promise<void> {
  await contractDeletePath('/api/v1/ai/chats/{chatId}', { chatId } as never);
}
