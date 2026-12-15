'use client';

// Public Facade for features/ai — external consumers import ONLY from '@/features/ai'.

export type { EditorPatchItem } from './types/message';

export { fluxTransport } from './transport/flux';
export {
  getTraceAudit,
  type AuditMessage,
  type ModelCallAuditRecord,
} from './transport/audit';
export {
  listCommands,
  listPresets,
  listSkills,
  type AgentPresetInfo,
  type SkillInfo,
  type SlashCommandInfo,
} from './transport/extensions';
export {
  deleteMcpServer,
  listMcpServers,
  refreshMcpServer,
  upsertMcpServer,
  type McpServerInfo,
  type McpServerUpsertInput,
} from './transport/mcp';
export {
  clearSpaceMemory,
  deleteSpaceMemory,
  listSpaceMemory,
  upsertSpaceMemory,
  type SpaceMemoryEntry,
} from './transport/memory';
export {
  resumeThreadRun,
  startThreadRun,
  type RunAccepted,
} from './transport/runs';
export {
  useAiCommandsQuery,
  useAiMcpServersQuery,
  useAiPresetsQuery,
  useAiSkillsQuery,
  useAiSpaceMemoryQuery,
  useAiTraceAuditQuery,
  useClearAiSpaceMemory,
  useDeleteAiMcpServer,
  useDeleteAiSpaceMemory,
  useRefreshAiMcpServer,
  useUpsertAiMcpServer,
  useUpsertAiSpaceMemory,
} from './engine/queries';

export { aiNotify } from './engine/notify';
export { threadPool } from './engine/pool';
export {
  toCompanionSpaceKey,
  useAiCompanionStore,
  useAiUIStore,
} from './engine/shell';
export { useAiThread } from './engine/use-thread';
export { useUndoToMessage } from './engine/turn-rewind';

export type { ContextTab, SourceEntry, SourceType } from './context/source.port';
export { useActiveAiSpace } from './context/space';
export { useTurnContext } from './context/use-context';

export type { MessageCodeActions } from './ui/parts/MessageParts';

export { Composer } from './ui/composer/Composer';
export { ContextPicker } from './ui/context/ContextPicker';

export { ChatPage } from './ui/workspace/ChatPage';
export { ChatSidebar } from './ui/workspace/ChatSidebar';
export { CompanionDrawer } from './ui/companion/CompanionDrawer';
export { CompanionHistory } from './ui/companion/CompanionHistory';
export {
  CompanionMessages,
  type CompanionSuggestionItem,
} from './ui/companion/CompanionMessages';
