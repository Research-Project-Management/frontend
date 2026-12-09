/**
 * settings.store.ts
 *
 * Store for editor user preferences, compiler settings, layout sizing, and typography.
 * Persisted in localStorage. Session lock & review flags are constrained by `editing-capability.policy`.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_COMPILER_ENGINE,
  type CompilerEngine,
  type CompileMode,
} from '@/features/editor/domain/types/compiler.types';
import type { TrackChangesViewMode } from '@/features/editor/domain/types/suggestion.types';
import { EDITOR_STORAGE_KEYS } from '@/features/editor/domain/constants/editor.constants';
import {
  deriveConstrainedLegacyFlags,
  deriveServerPermissionGrant,
  isServerGrantEditable,
  resolveEffectiveSessionMode,
  resolveNextUserModeIntent,
  type EffectiveSessionMode,
  type ServerPermissionGrant,
  type UserModeIntent,
  type WorkspacePermissionsSnapshot,
} from '@/features/editor/domain/permissions/editing-capability.policy';

export type { CompilerEngine, CompileMode, TrackChangesViewMode, UserModeIntent };
export type LayoutMode = 'split' | 'editor-only' | 'viewer-only';
export type EditorTheme =
  | 'auto'
  | 'latex-light'
  | 'latex-dark'
  | 'dracula'
  | 'monokai'
  | 'solarized-light'
  | 'solarized-dark'
  | 'github-light'
  | 'github-dark'
  | 'light'
  | 'dark';
export type KeybindingMode = 'standard' | 'vim' | 'emacs';
export type SettingsTab = 'editor' | 'compiler' | 'dictionary' | 'github';

export interface DocumentSettingsState {
  engine: CompilerEngine;
  compileMode: CompileMode;
  autoCompile: boolean;
  layout: LayoutMode;
  editorTheme: EditorTheme;
  keybinding: KeybindingMode;
  useCache: boolean;
  stopOnFirstError: boolean;
  stopOnValidationError: boolean;
  settingsPanelOpen: boolean;
  settingsActiveTab: SettingsTab;
  fontSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  editorMode: 'code' | 'visual';
  userModeIntent: UserModeIntent;
  serverPermissionGrant: ServerPermissionGrant;
  serverPermissions: WorkspacePermissionsSnapshot | null;
  reviewMode: boolean;
  trackChangesViewMode: TrackChangesViewMode;
  isHistoryOpen: boolean;
  isShortcutsOpen: boolean;
  isTemplateModalOpen: boolean;
  setIsShortcutsOpen: (open: boolean) => void;
  toggleShortcuts: () => void;
  spellCheck: boolean;
  spellCheckLanguage: string;
  texLiveVersion: string;
  fontFamily: string;
  lineHeight: number;
  autoCloseBrackets: boolean;
  linterEnabled: boolean;
  errorLensEnabled: boolean;
  aiAssistEnabled: boolean;
  autoComplete: boolean;
  previewEditorTabs: boolean;
  pdfViewer: 'builtin' | 'browser';
  showEditorTabs: boolean;
  showEquationPreview: boolean;
  pdfSpreadView: boolean;
  isLocked: boolean;
  syncScroll: boolean;
  mainBibFile: string;

  setMainBibFile: (bibFile: string) => void;
  setSyncScroll: (syncScroll: boolean) => void;
  toggleSyncScroll: () => void;
  setUserModeIntent: (intent: UserModeIntent) => void;
  syncServerPermissions: (permissions?: WorkspacePermissionsSnapshot | null) => void;
  setIsLocked: (isLocked: boolean) => void;
  setAutoComplete: (autoComplete: boolean) => void;
  setPreviewEditorTabs: (previewEditorTabs: boolean) => void;
  setPdfViewer: (pdfViewer: 'builtin' | 'browser') => void;
  setEngine: (engine: CompilerEngine) => void;
  setCompileMode: (compileMode: CompileMode) => void;
  setAutoCompile: (autoCompile: boolean) => void;
  setLayout: (layout: LayoutMode) => void;
  setEditorTheme: (editorTheme: EditorTheme) => void;
  setKeybinding: (keybinding: KeybindingMode) => void;
  setUseCache: (useCache: boolean) => void;
  setStopOnFirstError: (stop: boolean) => void;
  toggleStopOnFirstError: () => void;
  setStopOnValidationError: (stop: boolean) => void;
  toggleStopOnValidationError: () => void;
  setSettingsPanelOpen: (open: boolean) => void;
  toggleSettingsPanel: () => void;
  setSettingsActiveTab: (tab: SettingsTab) => void;
  openSettingsModal: (tab?: SettingsTab) => void;
  setIsHistoryOpen: (open: boolean) => void;
  toggleHistory: () => void;
  setIsTemplateModalOpen: (open: boolean) => void;
  toggleTemplateModal: () => void;
  setFontSize: (fontSize: number) => void;
  setFontFamily: (fontFamily: string) => void;
  setLineHeight: (lineHeight: number) => void;
  setWordWrap: (wordWrap: boolean) => void;
  setLineNumbers: (lineNumbers: boolean) => void;
  setEditorMode: (mode: 'code' | 'visual') => void;
  toggleEditorMode: () => void;
  setReviewMode: (reviewMode: boolean) => void;
  toggleReviewMode: () => void;
  setTrackChangesViewMode: (mode: TrackChangesViewMode) => void;
  setSpellCheck: (spellCheck: boolean) => void;
  toggleSpellCheck: () => void;
  setSpellCheckLanguage: (lang: string) => void;
  setTexLiveVersion: (texLiveVersion: string) => void;
  setAutoCloseBrackets: (enabled: boolean) => void;
  toggleAutoCloseBrackets: () => void;
  setLinterEnabled: (linterEnabled: boolean) => void;
  toggleLinterEnabled: () => void;
  setErrorLensEnabled: (enabled: boolean) => void;
  toggleErrorLensEnabled: () => void;
  setAiAssistEnabled: (enabled: boolean) => void;
  toggleAiAssistEnabled: () => void;
  setShowEditorTabs: (show: boolean) => void;
  toggleShowEditorTabs: () => void;
  setShowEquationPreview: (show: boolean) => void;
  toggleShowEquationPreview: () => void;
  setPdfSpreadView: (spread: boolean) => void;
  togglePdfSpreadView: () => void;
  suppressBadBoxes: boolean;
  suppressFontWarnings: boolean;
  suppressPackageWarnings: boolean;
  customSuppressedWarnings: string[];
  setSuppressBadBoxes: (suppress: boolean) => void;
  toggleSuppressBadBoxes: () => void;
  setSuppressFontWarnings: (suppress: boolean) => void;
  toggleSuppressFontWarnings: () => void;
  setSuppressPackageWarnings: (suppress: boolean) => void;
  toggleSuppressPackageWarnings: () => void;
  setCustomSuppressedWarnings: (patterns: string[]) => void;
  addSuppressedWarning: (pattern: string) => void;
  removeSuppressedWarning: (pattern: string) => void;
}

export function normalizeSpellCheckLanguage(lang?: string | null): string {
  if (!lang || !lang.trim()) return 'en-US';
  return lang.trim().replace(/_/g, '-');
}

function buildConstrainedModePatch(
  userModeIntent: UserModeIntent,
  serverPermissionGrant: ServerPermissionGrant,
  serverPermissions: WorkspacePermissionsSnapshot | null,
): Pick<
  DocumentSettingsState,
  'userModeIntent' | 'serverPermissionGrant' | 'serverPermissions' | 'isLocked' | 'reviewMode'
> {
  const { isLocked, reviewMode } = deriveConstrainedLegacyFlags({
    grant: serverPermissionGrant,
    userModeIntent,
    permissions: serverPermissions,
  });
  return {
    userModeIntent,
    serverPermissionGrant,
    serverPermissions,
    isLocked,
    reviewMode,
  };
}

const TRANSIENT_SETTINGS_KEYS = new Set<string>([
  'settingsPanelOpen',
  'settingsActiveTab',
  'isHistoryOpen',
  'isShortcutsOpen',
  'isTemplateModalOpen',
  'isLocked',
  'serverPermissionGrant',
  'serverPermissions',
]);

export const useSettingsStore = create<DocumentSettingsState>()(
  persist(
    (set) => ({
      engine: DEFAULT_COMPILER_ENGINE,
      compileMode: 'full',
      autoCompile: false,
      layout: 'split',
      editorTheme: 'auto',
      pdfSpreadView: false,
      userModeIntent: 'editing',
      serverPermissionGrant: 'unhydrated',
      serverPermissions: null,
      isLocked: false,
      syncScroll: true,
      keybinding: 'standard',
      useCache: true,
      settingsPanelOpen: false,
      settingsActiveTab: 'editor',
      fontSize: 15,
      wordWrap: true,
      lineNumbers: true,
      editorMode: 'code',
      reviewMode: false,
      trackChangesViewMode: 'changes',
      isHistoryOpen: false,
      isShortcutsOpen: false,
      isTemplateModalOpen: false,
      spellCheck: true,
      spellCheckLanguage: 'en-US',
      texLiveVersion: '2025',
      fontFamily: 'default',
      lineHeight: 1.6,
      autoCloseBrackets: true,
      linterEnabled: true,
      errorLensEnabled: false,
      aiAssistEnabled: true,
      autoComplete: true,
      previewEditorTabs: false,
      pdfViewer: 'builtin',
      showEditorTabs: true,
      showEquationPreview: true,
      stopOnFirstError: false,
      stopOnValidationError: true,
      mainBibFile: 'auto',

      setMainBibFile: (mainBibFile) => set({ mainBibFile }),
      setEngine: (engine) => set({ engine }),
      setCompileMode: (compileMode) => set({ compileMode }),
      setAutoCompile: (autoCompile) => set({ autoCompile }),
      setLayout: (layout) => set({ layout }),
      setEditorTheme: (editorTheme) => set({ editorTheme }),
      setKeybinding: (keybinding) => set({ keybinding }),
      setUseCache: (useCache) => set({ useCache }),
      setStopOnFirstError: (stopOnFirstError) => set({ stopOnFirstError }),
      toggleStopOnFirstError: () => set((s) => ({ stopOnFirstError: !s.stopOnFirstError })),
      setStopOnValidationError: (stopOnValidationError) => set({ stopOnValidationError }),
      toggleStopOnValidationError: () =>
        set((s) => ({ stopOnValidationError: !s.stopOnValidationError })),
      setSyncScroll: (syncScroll) => set({ syncScroll }),
      toggleSyncScroll: () => set((s) => ({ syncScroll: !s.syncScroll })),
      setSettingsPanelOpen: (settingsPanelOpen) => set({ settingsPanelOpen }),
      toggleSettingsPanel: () => set((s) => ({ settingsPanelOpen: !s.settingsPanelOpen })),
      setSettingsActiveTab: (settingsActiveTab) => set({ settingsActiveTab }),
      openSettingsModal: (tab) =>
        set((s) => ({
          settingsPanelOpen: true,
          settingsActiveTab: tab || s.settingsActiveTab || 'editor',
        })),
      setIsHistoryOpen: (isHistoryOpen) => set({ isHistoryOpen }),
      toggleHistory: () => set((s) => ({ isHistoryOpen: !s.isHistoryOpen })),
      setIsShortcutsOpen: (isShortcutsOpen) => set({ isShortcutsOpen }),
      toggleShortcuts: () => set((s) => ({ isShortcutsOpen: !s.isShortcutsOpen })),
      setIsTemplateModalOpen: (isTemplateModalOpen) => set({ isTemplateModalOpen }),
      toggleTemplateModal: () => set((s) => ({ isTemplateModalOpen: !s.isTemplateModalOpen })),
      setFontSize: (fontSize) => set({ fontSize }),
      setFontFamily: (fontFamily) => set({ fontFamily }),
      setLineHeight: (lineHeight) => set({ lineHeight }),
      setWordWrap: (wordWrap) => set({ wordWrap }),
      setLineNumbers: (lineNumbers) => set({ lineNumbers }),
      setEditorMode: (editorMode) => set({ editorMode }),
      toggleEditorMode: () =>
        set((s) => ({ editorMode: s.editorMode === 'code' ? 'visual' : 'code' })),

      setUserModeIntent: (intent) =>
        set((s) => {
          const nextIntent = resolveNextUserModeIntent(
            s.userModeIntent,
            intent,
            s.serverPermissionGrant,
          );
          return buildConstrainedModePatch(nextIntent, s.serverPermissionGrant, s.serverPermissions);
        }),

      syncServerPermissions: (permissions) =>
        set((s) => {
          const normalized = permissions ?? null;
          const nextGrant = deriveServerPermissionGrant(normalized);
          return buildConstrainedModePatch(s.userModeIntent, nextGrant, normalized);
        }),

      setIsLocked: (locked) =>
        set((s) => {
          const nextIntent: UserModeIntent = locked
            ? 'viewing'
            : s.userModeIntent === 'viewing'
              ? 'editing'
              : s.userModeIntent;
          return buildConstrainedModePatch(nextIntent, s.serverPermissionGrant, s.serverPermissions);
        }),

      setReviewMode: (reviewMode) =>
        set((s) => {
          if (reviewMode) {
            if (s.userModeIntent === 'viewing' || !isServerGrantEditable(s.serverPermissionGrant)) {
              return buildConstrainedModePatch(
                s.userModeIntent,
                s.serverPermissionGrant,
                s.serverPermissions,
              );
            }
            return buildConstrainedModePatch(
              'reviewing',
              s.serverPermissionGrant,
              s.serverPermissions,
            );
          }
          const nextIntent: UserModeIntent =
            s.userModeIntent === 'reviewing' ? 'editing' : s.userModeIntent;
          return buildConstrainedModePatch(nextIntent, s.serverPermissionGrant, s.serverPermissions);
        }),

      toggleReviewMode: () =>
        set((s) => {
          if (s.userModeIntent === 'viewing' || !isServerGrantEditable(s.serverPermissionGrant)) {
            return buildConstrainedModePatch(
              s.userModeIntent,
              s.serverPermissionGrant,
              s.serverPermissions,
            );
          }
          const nextIntent: UserModeIntent =
            s.userModeIntent === 'reviewing' ? 'editing' : 'reviewing';
          return buildConstrainedModePatch(nextIntent, s.serverPermissionGrant, s.serverPermissions);
        }),

      setTrackChangesViewMode: (trackChangesViewMode) => set({ trackChangesViewMode }),
      setSpellCheck: (spellCheck) => set({ spellCheck }),
      toggleSpellCheck: () => set((s) => ({ spellCheck: !s.spellCheck })),
      setSpellCheckLanguage: (spellCheckLanguage) =>
        set({ spellCheckLanguage: normalizeSpellCheckLanguage(spellCheckLanguage) }),
      setTexLiveVersion: (texLiveVersion) => set({ texLiveVersion }),
      setAutoCloseBrackets: (autoCloseBrackets) => set({ autoCloseBrackets }),
      toggleAutoCloseBrackets: () => set((s) => ({ autoCloseBrackets: !s.autoCloseBrackets })),
      setLinterEnabled: (linterEnabled) => set({ linterEnabled }),
      toggleLinterEnabled: () => set((s) => ({ linterEnabled: !s.linterEnabled })),
      setErrorLensEnabled: (errorLensEnabled) => set({ errorLensEnabled }),
      toggleErrorLensEnabled: () => set((s) => ({ errorLensEnabled: !s.errorLensEnabled })),
      setAiAssistEnabled: (aiAssistEnabled) => set({ aiAssistEnabled }),
      toggleAiAssistEnabled: () => set((s) => ({ aiAssistEnabled: !s.aiAssistEnabled })),
      setShowEditorTabs: (showEditorTabs) => set({ showEditorTabs }),
      toggleShowEditorTabs: () => set((s) => ({ showEditorTabs: !s.showEditorTabs })),
      setShowEquationPreview: (showEquationPreview) => set({ showEquationPreview }),
      toggleShowEquationPreview: () =>
        set((s) => ({ showEquationPreview: !s.showEquationPreview })),
      setPdfSpreadView: (pdfSpreadView) => set({ pdfSpreadView }),
      togglePdfSpreadView: () => set((s) => ({ pdfSpreadView: !s.pdfSpreadView })),
      setAutoComplete: (autoComplete) => set({ autoComplete }),
      setPreviewEditorTabs: (previewEditorTabs) => set({ previewEditorTabs }),
      setPdfViewer: (pdfViewer) => set({ pdfViewer }),
      suppressBadBoxes: false,
      suppressFontWarnings: false,
      suppressPackageWarnings: false,
      customSuppressedWarnings: [],

      setSuppressBadBoxes: (suppressBadBoxes) => set({ suppressBadBoxes }),
      toggleSuppressBadBoxes: () => set((s) => ({ suppressBadBoxes: !s.suppressBadBoxes })),
      setSuppressFontWarnings: (suppressFontWarnings) => set({ suppressFontWarnings }),
      toggleSuppressFontWarnings: () =>
        set((s) => ({ suppressFontWarnings: !s.suppressFontWarnings })),
      setSuppressPackageWarnings: (suppressPackageWarnings) => set({ suppressPackageWarnings }),
      toggleSuppressPackageWarnings: () =>
        set((s) => ({ suppressPackageWarnings: !s.suppressPackageWarnings })),
      setCustomSuppressedWarnings: (customSuppressedWarnings) => set({ customSuppressedWarnings }),
      addSuppressedWarning: (pattern) =>
        set((s) => {
          const trimmed = pattern.trim();
          if (!trimmed || s.customSuppressedWarnings.includes(trimmed)) return s;
          return { customSuppressedWarnings: [...s.customSuppressedWarnings, trimmed] };
        }),
      removeSuppressedWarning: (pattern) =>
        set((s) => ({
          customSuppressedWarnings: s.customSuppressedWarnings.filter((p) => p !== pattern),
        })),
    }),
    {
      name: EDITOR_STORAGE_KEYS.SETTINGS,
      version: 7,
      migrate: (persistedState: unknown, version: number) => {
        if (!persistedState || typeof persistedState !== 'object' || Array.isArray(persistedState)) {
          return version < 3
            ? { wordWrap: true, errorLensEnabled: false, spellCheckLanguage: 'en-US', pdfViewer: 'builtin' }
            : persistedState;
        }
        const next: Record<string, unknown> = { ...persistedState };
        if (version < 3) next.wordWrap = true;
        if (version < 4) {
          delete next.mainFile;
          delete next.notifyComments;
          delete next.notifyUpdates;
          if (next.settingsActiveTab === 'notifications') next.settingsActiveTab = 'editor';
        }
        if (version < 5) next.errorLensEnabled = false;
        if (version < 7) {
          next.pdfViewer = next.pdfViewer === 'browser' ? 'browser' : 'builtin';
        }
        next.spellCheckLanguage =
          typeof next.spellCheckLanguage === 'string'
            ? normalizeSpellCheckLanguage(next.spellCheckLanguage)
            : 'en-US';
        return next;
      },
      merge: (persistedState: unknown, currentState: DocumentSettingsState) => {
        const raw: Record<string, unknown> =
          persistedState && typeof persistedState === 'object' && !Array.isArray(persistedState)
            ? { ...persistedState }
            : {};
        const merged = { ...currentState, ...raw };
        merged.spellCheckLanguage = normalizeSpellCheckLanguage(merged.spellCheckLanguage);
        merged.pdfViewer = raw.pdfViewer === 'browser' ? 'browser' : 'builtin';
        const persistedIntent: UserModeIntent =
          raw.userModeIntent === 'reviewing' || (raw.userModeIntent === undefined && raw.reviewMode === true)
            ? 'reviewing'
            : 'editing';
        return {
          ...merged,
          ...buildConstrainedModePatch(
            persistedIntent,
            currentState.serverPermissionGrant,
            currentState.serverPermissions,
          ),
        };
      },
      partialize: (state) => {
        const persistedIntent: UserModeIntent =
          state.userModeIntent === 'reviewing' ? 'reviewing' : 'editing';
        return {
          ...Object.fromEntries(
            Object.entries(state).filter(([key]) => !TRANSIENT_SETTINGS_KEYS.has(key)),
          ),
          userModeIntent: persistedIntent,
          reviewMode: persistedIntent === 'reviewing',
        };
      },
    },
  ),
);

export function transitionEditorSessionMode(
  requestedMode: UserModeIntent,
  options?: { onEnterReviewing?: () => void },
): EffectiveSessionMode {
  const settings = useSettingsStore.getState();
  settings.setUserModeIntent(requestedMode);
  const updated = useSettingsStore.getState();
  const effective = resolveEffectiveSessionMode({
    grant: updated.serverPermissionGrant,
    userModeIntent: updated.userModeIntent,
    permissions: updated.serverPermissions,
  });
  if (effective.mode === 'reviewing') {
    options?.onEnterReviewing?.();
  }
  return effective;
}

function rehydrateEditorSettingsFromStorage(): Promise<void> | void {
  return useSettingsStore.persist.rehydrate();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e: StorageEvent) => {
    if (e.key === EDITOR_STORAGE_KEYS.SETTINGS && e.newValue !== null) {
      void rehydrateEditorSettingsFromStorage();
    }
  });
}
