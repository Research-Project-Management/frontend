'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { aiNotify } from './notify';
import {
  fluxTransport,
  getStoredModelId,
  hasAuthToken,
  normalizeSpaceId,
  setStoredModelId,
  subscribeStoredModelId,
  type AiModelInfo,
  type UserAiSettingsEnvelope,
} from '../transport/flux';
import {
  deleteSession,
  fetchSessions,
  renameSession,
} from '../transport/sessions';
import {
  deleteDocument,
  fetchDocumentContent,
  fetchDocuments,
  fetchKnowledgeQuota,
  promoteDocumentToKb,
  removeDocumentFromKb,
} from '../transport/docs';
import { getTraceAudit, type ModelCallAuditRecord } from '../transport/audit';
import {
  listCommands,
  listPresets,
  listSkills,
  type AgentPresetInfo,
  type SkillInfo,
  type SlashCommandInfo,
} from '../transport/extensions';
import {
  deleteMcpServer,
  listMcpServers,
  refreshMcpServer,
  upsertMcpServer,
  type McpServerInfo,
  type McpServerUpsertInput,
} from '../transport/mcp';
import {
  clearSpaceMemory,
  deleteSpaceMemory,
  listSpaceMemory,
  upsertSpaceMemory,
  type SpaceMemoryEntry,
} from '../transport/memory';
import type {
  ChatSession,
  DocumentItem,
  KnowledgeQuotaSummary,
} from '../types/session';

const DEFAULT_SCOPE = 'personal';

function keyScope(spaceId?: string | null): string {
  return normalizeSpaceId(spaceId) ?? DEFAULT_SCOPE;
}

export const aiKeys = {
  all: ['ai'] as const,
  models: () => [...aiKeys.all, 'models'] as const,
  commands: () => [...aiKeys.all, 'commands'] as const,
  presets: () => [...aiKeys.all, 'presets'] as const,
  skills: () => [...aiKeys.all, 'skills'] as const,
  memory: (spaceId?: string | null) =>
    [...aiKeys.all, 'memory', keyScope(spaceId)] as const,
  mcp: (spaceId?: string | null) =>
    [...aiKeys.all, 'mcp', keyScope(spaceId)] as const,
  traceAudit: (traceId: string, spaceId?: string | null) =>
    [...aiKeys.all, 'trace-audit', keyScope(spaceId), traceId] as const,
  sessions: (spaceId?: string | null) =>
    [...aiKeys.all, 'sessions', keyScope(spaceId)] as const,
  session: (chatId: string) => [...aiKeys.all, 'session', chatId] as const,
  documents: (spaceId?: string | null) =>
    [...aiKeys.all, 'documents', keyScope(spaceId)] as const,
  quota: (spaceId?: string | null) =>
    [...aiKeys.documents(spaceId), 'quota'] as const,
  documentContent: (docId: string, spaceId?: string | null) =>
    [...aiKeys.documents(spaceId), 'content', docId] as const,
};

export function invalidateAiSessions(
  queryClient: QueryClient,
  spaceId?: string | null,
): void {
  void queryClient.invalidateQueries({ queryKey: [...aiKeys.all, 'sessions'] });
  if (spaceId) {
    void queryClient.invalidateQueries({
      queryKey: aiKeys.sessions(spaceId),
    });
  }
}

const WORKSPACE_MUTATION_QUERY_ROOTS = [
  ['work-items'],
  ['labels'],
  ['project-labels'],
  ['projects'],
  ['project-overview'],
  ['project-analytics'],
  ['project-milestones'],
  ['archived-items'],
  ['library'],
  ['pages'],
] as const;

/** Refresh active workspace views (Kanban, List, Timeline, Labels, Library, Pages) after AI undo/rewind. */
export function invalidateWorkspaceAfterRevert(
  queryClient?: QueryClient | null,
  spaceId?: string | null,
): void {
  if (!queryClient) return;
  for (const root of WORKSPACE_MUTATION_QUERY_ROOTS) {
    void queryClient.invalidateQueries({ queryKey: [...root] });
  }
  invalidateAiSessions(queryClient, spaceId);
}

export function useAiSessions(spaceId?: string | null) {
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useQuery<ChatSession[]>({
    queryKey: aiKeys.sessions(normalized),
    queryFn: () => fetchSessions(normalized),
    staleTime: 30_000,
  });
}

export function useRenameAiSession(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;

  return useMutation({
    mutationFn: ({ chatId, title }: { chatId: string; title: string }) =>
      renameSession(chatId, title),
    onSuccess: (updated, vars) => {
      queryClient.setQueryData<ChatSession[]>(
        aiKeys.sessions(normalized),
        (prev) =>
          prev
            ? prev.map((c) =>
                c.id === vars.chatId
                  ? { ...c, title: updated.title || vars.title }
                  : c,
              )
            : prev,
      );
      void queryClient.invalidateQueries({ queryKey: [...aiKeys.all, 'sessions'] });
    },
    onError: (err) => {
      aiNotify.error('Could not rename chat', err, 'ai-rename-chat');
    },
  });
}

export function useDeleteAiSession(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;

  return useMutation({
    mutationFn: (chatId: string) => deleteSession(chatId),
    onSuccess: (_res, chatId) => {
      queryClient.setQueryData<ChatSession[]>(
        aiKeys.sessions(normalized),
        (prev) => (prev ? prev.filter((c) => c.id !== chatId) : prev),
      );
      void queryClient.invalidateQueries({ queryKey: [...aiKeys.all, 'sessions'] });
    },
    onError: (err) => {
      aiNotify.error('Could not delete chat', err, 'ai-delete-chat');
    },
  });
}

export function useAiDocuments(spaceId?: string | null, enabled = true) {
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useQuery<DocumentItem[]>({
    queryKey: aiKeys.documents(normalized),
    queryFn: () => fetchDocuments(normalized ?? undefined),
    enabled,
    staleTime: 30_000,
  });
}

export function useAiDocumentContent(
  docId: string | null,
  spaceId?: string | null,
) {
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useQuery<{ text: string }>({
    queryKey: aiKeys.documentContent(docId ?? '', normalized),
    queryFn: () => {
      if (!docId) {
        return Promise.resolve({ text: '' });
      }
      return fetchDocumentContent(docId, normalized);
    },
    enabled: Boolean(docId),
    staleTime: 5 * 60_000,
  });
}

export function useDeleteAiDocument(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;

  return useMutation({
    mutationFn: (docId: string) => deleteDocument(docId, normalized),
    onSuccess: (_res, docId) => {
      queryClient.setQueryData<DocumentItem[]>(
        aiKeys.documents(normalized),
        (prev) => (prev ? prev.filter((d) => d.id !== docId) : prev),
      );
      void queryClient.invalidateQueries({
        queryKey: aiKeys.documents(normalized),
      });
    },
    onError: (err) => {
      aiNotify.error('Could not delete document', err, 'ai-delete-doc');
    },
  });
}

export function useAiKnowledgeQuota(spaceId?: string | null, enabled = true) {
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useQuery<KnowledgeQuotaSummary>({
    queryKey: aiKeys.quota(normalized),
    queryFn: () => fetchKnowledgeQuota(normalized ?? undefined),
    enabled,
    staleTime: 15_000,
  });
}

export function usePromoteAiDocument(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;

  return useMutation({
    mutationFn: (docId: string) =>
      promoteDocumentToKb(docId, normalized ?? undefined),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: aiKeys.documents(normalized),
      });
    },
    onError: (err) => {
      aiNotify.error(
        'Could not add document to Knowledge Base',
        err,
        'ai-promote-kb',
      );
    },
  });
}

export function useDemoteAiDocument(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;

  return useMutation({
    mutationFn: (docId: string) =>
      removeDocumentFromKb(docId, normalized ?? undefined),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: aiKeys.documents(normalized),
      });
    },
    onError: (err) => {
      aiNotify.error(
        'Could not remove document from Knowledge Base',
        err,
        'ai-demote-kb',
      );
    },
  });
}

export { fluxTransport, type AiModelInfo };

/** Fetch the platform-managed LLM Model Catalog options for the AI selector. */
export function useAiModelsQuery() {
  return useQuery<AiModelInfo[]>({
    queryKey: aiKeys.models(),
    queryFn: () => fluxTransport.listModels(),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export interface AiByokStatus {
  isActive: boolean;
  provider?: string;
  model?: string;
}

/** Read user BYOK status from the shared `['user', 'settings']` query cache. */
export function useAiByokStatus(): AiByokStatus {
  const { data } = useQuery<UserAiSettingsEnvelope>({
    queryKey: ['user', 'settings'],
    queryFn: () => fluxTransport.getUserSettings(),
    enabled: hasAuthToken(),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const byok = data?.settings?.editorConfig?.aiByok;
  const isActive = Boolean(byok?.enabled && (byok.hasApiKey ?? true));
  return {
    isActive,
    provider: byok?.provider,
    model: byok?.model,
  };
}

const getServerModelSnapshot = () => 'auto';

/** Synced selected AI model ID backed by `localStorage` across mounted Composers. */
export function useSelectedAiModel(): readonly [string, (modelId: string) => void] {
  const modelId = useSyncExternalStore(
    subscribeStoredModelId,
    getStoredModelId,
    getServerModelSnapshot,
  );
  const setModelId = useCallback((nextId: string) => {
    setStoredModelId(nextId);
  }, []);
  return [modelId, setModelId] as const;
}

export function useAiCommandsQuery() {
  return useQuery<SlashCommandInfo[]>({
    queryKey: aiKeys.commands(),
    queryFn: () => listCommands(),
    enabled: hasAuthToken(),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useAiPresetsQuery() {
  return useQuery<AgentPresetInfo[]>({
    queryKey: aiKeys.presets(),
    queryFn: () => listPresets(),
    enabled: hasAuthToken(),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useAiSkillsQuery() {
  return useQuery<{ skills: SkillInfo[]; digest: string }>({
    queryKey: aiKeys.skills(),
    queryFn: () => listSkills(),
    enabled: hasAuthToken(),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useAiSpaceMemoryQuery(spaceId?: string | null) {
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useQuery<SpaceMemoryEntry[]>({
    queryKey: aiKeys.memory(normalized),
    queryFn: () => listSpaceMemory(normalized),
    enabled: hasAuthToken(),
    staleTime: 15_000,
  });
}

export function useUpsertAiSpaceMemory(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      upsertSpaceMemory(key, value, normalized),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.memory(normalized) });
    },
    onError: (err) => {
      aiNotify.error('Could not save preference', err, 'ai-memory-save');
    },
  });
}

export function useDeleteAiSpaceMemory(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useMutation({
    mutationFn: (key: string) => deleteSpaceMemory(key, normalized),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.memory(normalized) });
    },
    onError: (err) => {
      aiNotify.error('Could not delete preference', err, 'ai-memory-delete');
    },
  });
}

export function useClearAiSpaceMemory(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useMutation({
    mutationFn: () => clearSpaceMemory(normalized),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.memory(normalized) });
    },
    onError: (err) => {
      aiNotify.error('Could not clear preferences', err, 'ai-memory-clear');
    },
  });
}

export function useAiMcpServersQuery(spaceId?: string | null) {
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useQuery<McpServerInfo[]>({
    queryKey: aiKeys.mcp(normalized),
    queryFn: () => listMcpServers(normalized),
    enabled: hasAuthToken(),
    staleTime: 15_000,
  });
}

export function useUpsertAiMcpServer(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useMutation({
    mutationFn: async ({
      slug,
      input,
    }: {
      slug: string;
      input: McpServerUpsertInput;
    }): Promise<{ server: McpServerInfo; refreshError?: string }> => {
      const saved = await upsertMcpServer(slug, input, normalized);
      if (input.enabled === false) {
        return { server: saved };
      }
      try {
        const refreshed = await refreshMcpServer(saved.slug, normalized);
        return { server: refreshed };
      } catch (err) {
        return {
          server: saved,
          refreshError: err instanceof Error ? err.message : 'Tool discovery failed',
        };
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.mcp(normalized) });
    },
    onError: (err) => {
      aiNotify.error('Could not save MCP server', err, 'ai-mcp-save');
    },
  });
}

export function useRefreshAiMcpServer(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useMutation({
    mutationFn: (slug: string) => refreshMcpServer(slug, normalized),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.mcp(normalized) });
    },
    onError: (err) => {
      aiNotify.error('Could not refresh MCP tools', err, 'ai-mcp-refresh');
    },
  });
}

export function useDeleteAiMcpServer(spaceId?: string | null) {
  const queryClient = useQueryClient();
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useMutation({
    mutationFn: (slug: string) => deleteMcpServer(slug, normalized),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.mcp(normalized) });
    },
    onError: (err) => {
      aiNotify.error('Could not remove MCP server', err, 'ai-mcp-delete');
    },
  });
}

export function useAiTraceAuditQuery(
  traceId: string | null | undefined,
  spaceId?: string | null,
  enabled = false,
) {
  const cleanTraceId = traceId?.trim() || '';
  const normalized = normalizeSpaceId(spaceId) ?? null;
  return useQuery<ModelCallAuditRecord[]>({
    queryKey: aiKeys.traceAudit(cleanTraceId, normalized),
    queryFn: () => getTraceAudit(cleanTraceId, normalized),
    enabled: Boolean(cleanTraceId) && enabled && hasAuthToken(),
    staleTime: 60_000,
    retry: false,
  });
}

export type {
  AgentPresetInfo,
  McpServerInfo,
  McpServerUpsertInput,
  ModelCallAuditRecord,
  SkillInfo,
  SlashCommandInfo,
  SpaceMemoryEntry,
};
