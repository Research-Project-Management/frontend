/**
 * src/features/editor/core/index.ts
 *
 * Core Workbench Subsystem Public Seam & Central Spine (Matt Pocock Deep Module).
 *
 * Responsibilities:
 * - Central Command Bus (IEditorCommandBus) & strongly-typed discriminated unions.
 * - CodeMirror 6 Host, Extension Compartments, Keymaps & Themes.
 * - Unified Workspace, Document, Layout & Collaboration Stores.
 * - Workbench Layout Shell (ActivityBar, Topbar, WorkbenchShell).
 */

// 1. Event Bus Spine
export {
  editorCommandBus,
  registerDefaultBridges,
} from './bus/command-bus';
export {
  getActiveEditorEngine,
  setActiveEditorEngine,
  getActiveEditorContent,
  setActivePdfViewer,
  registerEditorEngine,
  unregisterEditorEngine,
  getEditorEngineForFile,
  getAllRegisteredEngines,
} from './bus/engine-registry';
export { useEditorInstance } from './hooks/useEditorInstance';
export { useEditorScope } from './hooks/useEditorScope';
export {
  useElementVirtualizer,
  type ElementVirtualizerOptions,
  type ElementVirtualizerSnapshot,
} from './hooks/useElementVirtualizer';
export {
  resolveEditorScope,
  resolveEditorScopeFromState,
  resolvePageScope,
  buildPageScopeHref,
  PERSONAL_SPACE_PARAM,
  PERSONAL_LIBRARY_SCOPE_KEY,
  type PageScope,
  type PageScopeInput,
  type PageSpaceKind,
  type PageEditorSubpath,
  type BuildPageEditorHrefOptions,
  type ResolvedEditorScope,
  type EditorScopeOverrides,
} from './coordinator/editor-scope';

export type {
  IEditorCommandBus,
  EditorCommand,
  CommandBusMiddleware,
  LatexFormatType,
  SidebarPanelName,
  DialogName,
  EditorDiagnosticItem,
} from './bus/command-bus.port';
export type { IEditorEngine } from '@/features/editor/domain/types/ports/editor-engine.port';

export {
  createFoldAwareMarkerFilter,
  getGutterClassMarker,
  projectLineThroughFolds,
} from './engine/codemirror/gutter-primitives';

// 2. Workbench Stores
export {
  useWorkspaceStore,
  rehydrateEditorPageFromStorage,
} from './store/workspace.store';
export type {
  ActivityBarTab,
  EditorSplitMode,
  ActiveEditorPane,
  LayoutState,
  EditorTab,
  WorkspaceTab,
  HydratePageTabsOptions,
} from './store/workspace.store';
export {
  setEditorTabsStorageProvider,
  setEditorWindowStorageProvider,
  mergeEditorTabsWithStorage,
  saveEditorTabsForPage,
  flushPendingEditorTabSaves,
  loadEditorTabsForPage,
} from './store/editor-tabs-storage.adapter';
export type {
  PersistedSplitMode,
  StorageLike,
  SerializedEditorTab,
  PersistedPageTabsEntry,
  EditorTabsEnvelope,
  PersistedWindowPageState,
  EditorWindowStateMap,
  SaveEditorTabsOptions,
} from './store/editor-tabs-storage.adapter';

export {
  usePageStore,
} from './store/editor.store';

export {
  useSettingsStore,
  normalizeSpellCheckLanguage,
} from './store/settings.store';
export type {
  TrackChangesViewMode,
  CompilerEngine,
  CompileMode,
  LayoutMode,
  EditorTheme,
  KeybindingMode,
  SettingsTab,
} from './store/settings.store';

export * from '@/features/editor/domain/constants/editor.constants';

export {
  useDocumentCollaborationStore,
} from './store/collaboration.store';
export type {
  CollaboratorPresenceInfo,
  PendingComment,
  DocumentCollaborationState,
} from './store/collaboration.store';

export {
  useSearchStore,
} from './store/search.store';

export {
  useSafeQueryClient,
} from './queries/safe-query-client';

export type { CompileError } from '@/features/editor/domain/types/compiler.types';

// 3. Shell presentation components (WorkbenchLayout, PrimarySidebar, ...) are intentionally
// NOT re-exported here: they import subsystem barrels, which would create import cycles.
// Import them from '@/features/editor/core/shell/<Component>' instead.

// 4. Core Engine Coordinators
export {
  sessionCoordinator,
  SessionCoordinator,
  shouldUseRealtimePersistence,
  type DocumentPersistencePort,
  type DocumentSessionOptions,
  type DocumentConflict,
  type DocumentFlushResult,
  type ConflictListener,
} from './coordinator/session.coordinator';

export {
  workspaceCoordinator,
  WorkspaceCoordinator,
} from './coordinator/workspace.coordinator';

export {
  documentFacade,
  DocumentFacade,
  type ProjectFileReadModel,
} from './coordinator/document.facade';

export { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';

import './sdk/register-sdk-ports';

export {
  diagnosticsCoordinator,
  DiagnosticsCoordinator,
} from './diagnostics';
export {
  navigationCoordinator,
  NavigationCoordinator,
} from './navigation';

// 5. Pages Backend Services & API Contracts
export {
  pagesService,
} from '@/features/editor/sdk/pages.service';
export {
  PAGES_API_BASE,
} from '@/features/editor/sdk/pages/base';
