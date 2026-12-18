'use client';

// Public Facade for features/ai — external consumers import ONLY from '@/features/ai'.

export type { EditorPatchItem } from './types/message';

export { fluxTransport } from './transport/flux';
export {
  listCommands,
  type SlashCommandInfo,
} from './transport/extensions';
export {
  resumeThreadRun,
  startThreadRun,
  type RunAccepted,
} from './transport/runs';
export {
  useAiCommandsQuery,
  useAiDocuments,
  useDeleteAiDocument,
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

export {
  ACCEPTED_FILE_TYPES,
  type ContextTab,
  type SourceEntry,
  type SourceType,
} from './context/source.port';
export { useFileUpload } from './context/upload';
export type { DocumentItem } from './types/session';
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
