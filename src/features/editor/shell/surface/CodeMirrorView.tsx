/**
 * CodeMirrorView.tsx
 *
 * Core CodeMirror 6 Editor View (Block 6: UI Features Layer).
 * Location: `features/editor/core/surface/CodeMirrorView.tsx`
 */

'use client';

import React, { useEffect, useRef, useMemo, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { type Extension, type StateEffect } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { forceLinting } from '@codemirror/lint';
import type * as Y from 'yjs';

import {
  reconfigureEditorCompartments,
  type EditorRuntimeConfig,
} from './codemirror-preset';
import {
  YjsCodeMirrorAdapter,
  type YjsCollabOptions,
} from '@/features/editor/core/engine/collaboration/yjs-codemirror-adapter';
import {
  clearDiffEffect,
  proposeDiffEffect,
} from '@/features/editor/core/engine/extensions/inline-diff';
import { CodeMirrorEngineAdapter } from '@/features/editor/core/engine/adapters/codemirror.adapter';
import { aiCoordinator } from '@/features/editor/subsystems/ai';
import {
  reviewCoordinator,
  setReviewModeEffect,
  setViewModeEffect,
  useReviewSync,
} from '@/features/editor/subsystems/review';
import {
  setErrorLensDiagnosticsEffect,
  setCompilerDiagnosticsEffect,
} from '@/features/editor/subsystems/diagnostics';
import { diagnosticsCoordinator } from '@/features/editor/core/diagnostics';
import { navigationCoordinator } from '@/features/editor/core/navigation';
import { sessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';
import {
  setActiveEditorEngine,
  registerEditorEngine,
  unregisterEditorEngine,
} from '@/features/editor/core/bus/engine-registry';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { warmEditorStatePool } from '@/features/editor/domain/workspace/editor-tab-pool.domain';
import { getActiveYjsProvider } from '@/features/editor/core/collaboration/realtime.facade';
import { cn } from '@/shared/lib/utils';

import {
  buildEditorState,
  createCodeMirrorUpdateListener,
  createEditorViewCoordinateResolver,
  flushViewState,
  restoreViewState,
  applyExternalDiffToView,
  reconfigureYjsBindingInView,
  resolveInitialEditorDocumentText,
  seedEmptyYTextOnce,
  type BuildEditorStateOptions,
  type PendingContentSyncHandle,
} from './codemirror-state-factory';
import { attachCodeMirrorBusListeners } from './useCodeMirrorBusSync';

export { buildEditorState, type BuildEditorStateOptions };

export interface CodeMirrorViewProps {
  fileId: string;
  filePath: string;
  value: string;
  onChange?: (nextValue: string) => void;
  yText?: Y.Text | null;
  awareness?: YjsCollabOptions['awareness'];
  isRealtimeConnected?: boolean;
  readOnly?: boolean;
  className?: string;
  projectId?: string;
  isActive?: boolean;
  isSecondary?: boolean;
  onCursorChange?: (line: number, column: number) => void;
}

export function CodeMirrorView({
  fileId,
  filePath,
  value,
  onChange,
  yText,
  awareness,
  isRealtimeConnected = false,
  readOnly = false,
  className,
  projectId,
  isActive = true,
  isSecondary = false,
  onCursorChange,
}: CodeMirrorViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const adapterRef = useRef<CodeMirrorEngineAdapter | null>(null);
  const [activeEditorView, setActiveEditorView] = React.useState<EditorView | null>(null);
  const collabAdapter = useMemo(() => new YjsCodeMirrorAdapter(), []);

  const currentFileIdRef = useRef<string>(fileId);
  const currentFilePathRef = useRef<string>(filePath);
  const isSecondaryRef = useRef<boolean>(isSecondary);

  const {
    keybinding,
    lineNumbers,
    wordWrap,
    reviewMode,
    trackChangesViewMode,
    spellCheck,
    spellCheckLanguage,
    fontSize,
    fontFamily,
    lineHeight,
    editorTheme,
    editorMode,
    errorLensEnabled,
    autoCloseBrackets,
    showEquationPreview,
    autoComplete,
    linterEnabled,
  } = useSettingsStore(
    useShallow((s) => ({
      keybinding: s.keybinding,
      lineNumbers: s.lineNumbers,
      wordWrap: s.wordWrap,
      reviewMode: s.reviewMode,
      trackChangesViewMode: s.trackChangesViewMode,
      spellCheck: s.spellCheck,
      spellCheckLanguage: s.spellCheckLanguage,
      fontSize: s.fontSize,
      fontFamily: s.fontFamily,
      lineHeight: s.lineHeight,
      editorTheme: s.editorTheme,
      editorMode: s.editorMode,
      errorLensEnabled: s.errorLensEnabled,
      autoCloseBrackets: s.autoCloseBrackets,
      showEquationPreview: s.showEquationPreview,
      autoComplete: s.autoComplete,
      linterEnabled: s.linterEnabled,
    })),
  );

  useReviewSync(fileId, activeEditorView);

  const onChangeRef = useRef(onChange);
  const yTextRef = useRef(yText);
  const isRealtimeConnectedRef = useRef(isRealtimeConnected);
  const onCursorChangeRef = useRef(onCursorChange);
  const isActiveRef = useRef(isActive);

  React.useLayoutEffect(() => {
    isSecondaryRef.current = isSecondary;
    onChangeRef.current = onChange;
    yTextRef.current = yText;
    isRealtimeConnectedRef.current = isRealtimeConnected;
    onCursorChangeRef.current = onCursorChange;
    isActiveRef.current = isActive;
  });

  const syncErrorLens = useCallback(
    (
      targetView: EditorView,
      targetFilePath: string,
      options?: { syncCompilerGutter?: boolean },
    ) => {
      const diags = diagnosticsCoordinator.getDiagnosticsForFile(targetFilePath);
      const effects = [
        setErrorLensDiagnosticsEffect.of({
          diagnostics: diags,
          filePath: targetFilePath,
        }),
        ...(options?.syncCompilerGutter === false
          ? []
          : [setCompilerDiagnosticsEffect.of(diags)]),
      ];
      targetView.dispatch({ effects });
    },
    [],
  );

  const pendingContentSyncRef = useRef<PendingContentSyncHandle | null>(null);

  const cancelPendingContentSync = useCallback(() => {
    const pending = pendingContentSyncRef.current;
    if (!pending) return;
    cancelAnimationFrame(pending.rafId);
    pendingContentSyncRef.current = null;
  }, []);

  const flushPendingContentSync = useCallback(() => {
    const pending = pendingContentSyncRef.current;
    if (!pending) return;
    cancelAnimationFrame(pending.rafId);
    pendingContentSyncRef.current = null;
    if (!sessionCoordinator.isDocDeleted(pending.fileId)) {
      pending.flush();
    }
  }, []);

  const viewUpdateListenerRef = useRef<Extension | null>(null);

  const createStateForDocument = useCallback(
    (docFileId: string, docFilePath: string, docValue: string) => {
      if (!viewUpdateListenerRef.current) {
        viewUpdateListenerRef.current = createCodeMirrorUpdateListener({
          adapterRef,
          currentFileIdRef,
          yTextRef,
          isRealtimeConnectedRef,
          onChangeRef,
          onCursorChangeRef,
          pendingContentSyncRef,
        });
      }
      const provider = docFileId ? getActiveYjsProvider(docFileId, projectId) : null;
      const initialText = resolveInitialEditorDocumentText(docFileId, docValue, yText, !provider || provider.isSynced);
      return buildEditorState({
        fileId: docFileId,
        filePath: docFilePath,
        initialText,
        readOnly,
        lineNumbers,
        wordWrap,
        keybinding,
        errorLensEnabled,
        spellCheck,
        spellCheckLanguage,
        projectId,
        editorTheme,
        fontSize,
        fontFamily,
        lineHeight,
        editorMode,
        trackChangesViewMode,
        reviewMode,
        autoCloseBrackets,
        enableMathPreview: showEquationPreview,
        enableAutocomplete: autoComplete,
        enableLinter: linterEnabled,
        collabAdapter,
        yText: yText ?? null,
        awareness,
        viewUpdateListener: viewUpdateListenerRef.current,
        warmSnapshot: warmEditorStatePool.get(docFileId),
      });
    },
    [
      yText,
      readOnly,
      lineNumbers,
      wordWrap,
      keybinding,
      errorLensEnabled,
      spellCheck,
      spellCheckLanguage,
      projectId,
      editorTheme,
      fontSize,
      fontFamily,
      lineHeight,
      editorMode,
      trackChangesViewMode,
      reviewMode,
      autoCloseBrackets,
      showEquationPreview,
      autoComplete,
      linterEnabled,
      collabAdapter,
      awareness,
    ],
  );

  const currentRuntimeConfig: EditorRuntimeConfig = useMemo(
    () => ({
      readOnly,
      lineNumbers,
      lineWrapping: wordWrap,
      keybinding,
      spellCheck,
      spellCheckLanguage,
      projectId,
      editorTheme,
      fontSize,
      fontFamily,
      lineHeight,
      visualMode: editorMode === 'visual',
      errorLensEnabled,
      autoCloseBrackets,
      enableMathPreview: showEquationPreview,
      enableAutocomplete: autoComplete,
      enableLinter: linterEnabled,
      enableDiagnosticsGutter: true,
      filePath,
    }),
    [
      readOnly,
      lineNumbers,
      wordWrap,
      keybinding,
      spellCheck,
      spellCheckLanguage,
      projectId,
      editorTheme,
      fontSize,
      fontFamily,
      lineHeight,
      editorMode,
      errorLensEnabled,
      autoCloseBrackets,
      showEquationPreview,
      autoComplete,
      linterEnabled,
      filePath,
    ],
  );

  const prevConfigRef = useRef<{
    runtime: EditorRuntimeConfig;
    reviewMode: boolean;
    trackChangesViewMode: string;
  } | null>(null);
  const boundYTextRef = useRef<Y.Text | null>(yText ?? null);

  const latestLifecycleRef = useRef({
    fileId,
    filePath,
    value,
    yText,
    currentRuntimeConfig,
    reviewMode,
    trackChangesViewMode,
    createStateForDocument,
    syncErrorLens,
    flushPendingContentSync,
    cancelPendingContentSync,
  });

  React.useLayoutEffect(() => {
    latestLifecycleRef.current = {
      fileId,
      filePath,
      value,
      yText,
      currentRuntimeConfig,
      reviewMode,
      trackChangesViewMode,
      createStateForDocument,
      syncErrorLens,
      flushPendingContentSync,
      cancelPendingContentSync,
    };
  });

  // ── Persistent Editor View Mount Lifecycle (Runs ONCE per container) ───────
  useEffect(() => {
    if (!containerRef.current) return undefined;
    const init = latestLifecycleRef.current;

    currentFileIdRef.current = init.fileId;
    currentFilePathRef.current = init.filePath;
    boundYTextRef.current = init.yText ?? null;

    const state = init.createStateForDocument(init.fileId, init.filePath, init.value);
    const view = new EditorView({ state, parent: containerRef.current });

    viewRef.current = view;
    prevConfigRef.current = {
      runtime: init.currentRuntimeConfig,
      reviewMode: init.reviewMode,
      trackChangesViewMode: init.trackChangesViewMode,
    };
    setActiveEditorView(view);
    reviewCoordinator.bindEditorView(view, init.fileId);

    const engineAdapter = new CodeMirrorEngineAdapter(view);
    adapterRef.current = engineAdapter;
    registerEditorEngine(init.fileId, engineAdapter);
    if (isActiveRef.current) {
      setActiveEditorEngine(engineAdapter);
    }

    const handleFocus = () => {
      if (adapterRef.current) setActiveEditorEngine(adapterRef.current);
    };
    view.dom.addEventListener('focus', handleFocus, true);
    view.dom.addEventListener('mousedown', handleFocus, true);

    restoreViewState(view, init.fileId, state.doc.length);
    const initialPendingDiff = aiCoordinator.consumePendingDiffForFile(
      init.fileId,
      state.doc.toString(),
    );
    if (initialPendingDiff) {
      const docLen = state.doc.length;
      const from = Math.max(0, Math.min(initialPendingDiff.from, docLen));
      const to = Math.max(from, Math.min(initialPendingDiff.to, docLen));
      view.dispatch({ effects: [proposeDiffEffect.of({ ...initialPendingDiff, from, to })] });
    }
    init.syncErrorLens(view, init.filePath);
    if (isActiveRef.current) {
      navigationCoordinator.registerEditorView(init.fileId, init.filePath);
    }

    const teardownBus = attachCodeMirrorBusListeners({
      view,
      engineAdapter,
      viewRef,
      adapterRef,
      currentFileIdRef,
      currentFilePathRef,
      isSecondaryRef,
      yTextRef,
      syncErrorLens: init.syncErrorLens,
      setActiveEditorView,
      handleFocus,
    });
    return () => {
      latestLifecycleRef.current.flushPendingContentSync();
      teardownBus();
    };
  }, []);

  // ── Zero-Remount Document Swapping via view.setState ──────────────────────
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const prevFileId = currentFileIdRef.current;
    const prevFilePath = currentFilePathRef.current;
    const prevDocKey = prevFileId || prevFilePath;
    const nextDocKey = (fileId || '') || (filePath || '');
    const isSameDoc = prevDocKey !== '' && prevDocKey === nextDocKey;

    if (isSameDoc) {
      if (prevFilePath !== filePath) {
        currentFilePathRef.current = filePath;
        if (isActiveRef.current) {
          navigationCoordinator.registerEditorView(fileId, filePath);
        }
      }
      return;
    }

    const latest = latestLifecycleRef.current;
    latest.flushPendingContentSync();
    flushViewState(view, prevFileId);
    reviewCoordinator.unbindEditorView(view, prevFileId);
    if (adapterRef.current) {
      unregisterEditorEngine(prevFileId, adapterRef.current);
    }

    const nextState = latest.createStateForDocument(fileId, filePath, latest.value);
    view.setState(nextState);

    const nextPendingDiff = aiCoordinator.consumePendingDiffForFile(
      fileId,
      nextState.doc.toString(),
    );
    if (nextPendingDiff) {
      const docLen = nextState.doc.length;
      const from = Math.max(0, Math.min(nextPendingDiff.from, docLen));
      const to = Math.max(from, Math.min(nextPendingDiff.to, docLen));
      view.dispatch({ effects: [proposeDiffEffect.of({ ...nextPendingDiff, from, to })] });
    } else {
      view.dispatch({ effects: clearDiffEffect.of() });
    }
    boundYTextRef.current = latest.yText ?? null;
    prevConfigRef.current = {
      runtime: latest.currentRuntimeConfig,
      reviewMode: latest.reviewMode,
      trackChangesViewMode: latest.trackChangesViewMode,
    };

    currentFileIdRef.current = fileId;
    currentFilePathRef.current = filePath;

    restoreViewState(view, fileId, nextState.doc.length);
    reviewCoordinator.bindEditorView(view, fileId);
    latest.syncErrorLens(view, filePath);
    forceLinting(view);

    if (adapterRef.current) {
      adapterRef.current.setView(view);
      registerEditorEngine(fileId, adapterRef.current);
      if (isActiveRef.current) {
        setActiveEditorEngine(adapterRef.current);
        navigationCoordinator.registerEditorView(fileId, filePath);
      }
    }
  }, [fileId, filePath]);

  useEffect(() => {
    if (isActive && adapterRef.current) {
      setActiveEditorEngine(adapterRef.current);
    }
  }, [isActive]);

  useEffect(() => {
    if (!viewRef.current || value === undefined) return;
    if (currentFileIdRef.current !== fileId) return;
    if (yText && yText.length > 0) return;
    if (yTextRef.current) {
      const provider = fileId ? getActiveYjsProvider(fileId, projectId) : null;
      if (!provider || provider.isSynced) {
        seedEmptyYTextOnce(yTextRef.current, value);
      }
      return;
    }
    applyExternalDiffToView(viewRef.current, value);
  }, [value, fileId, projectId, yText]);

  // ── 0ms Batched Dynamic Compartment Reconfiguration Seam (No View Re-mount) ──
  useEffect(() => {
    const view = viewRef.current;
    const prev = prevConfigRef.current;
    if (!view || !prev) return;

    const additionalEffects: StateEffect<unknown>[] = [];
    if (prev.trackChangesViewMode !== trackChangesViewMode) {
      additionalEffects.push(setViewModeEffect.of(trackChangesViewMode));
    }
    if (prev.reviewMode !== reviewMode) {
      additionalEffects.push(setReviewModeEffect.of(reviewMode));
    }
    if (prev.runtime.visualMode !== currentRuntimeConfig.visualMode) {
      additionalEffects.push(
        EditorView.scrollIntoView(view.state.selection.main.head, { y: 'center' }),
      );
    }

    const errorLensActivated =
      !prev.runtime.errorLensEnabled && currentRuntimeConfig.errorLensEnabled;
    const filePathChanged = prev.runtime.filePath !== currentRuntimeConfig.filePath;

    reconfigureEditorCompartments(view, prev.runtime, currentRuntimeConfig, additionalEffects);

    prevConfigRef.current = {
      runtime: currentRuntimeConfig,
      reviewMode,
      trackChangesViewMode,
    };

    if (errorLensActivated || filePathChanged) {
      syncErrorLens(view, currentFilePathRef.current);
    }
  }, [currentRuntimeConfig, reviewMode, trackChangesViewMode, syncErrorLens]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const provider = fileId ? getActiveYjsProvider(fileId, projectId) : null;
    const canSeedEmptyYText = !provider || provider.isSynced;
    reconfigureYjsBindingInView(
      view,
      boundYTextRef,
      yText ?? null,
      awareness,
      collabAdapter,
      canSeedEmptyYText,
    );
  }, [yText, awareness, collabAdapter, fileId, projectId]);

  useEffect(() => {
    if (!activeEditorView || !fileId) return undefined;
    const provider = getActiveYjsProvider(fileId, projectId);
    if (!provider) return undefined;
    if ((yText && provider.yText !== yText) || (awareness && provider.awareness !== awareness)) {
      return undefined;
    }
    const resolver = createEditorViewCoordinateResolver(activeEditorView);
    provider.setCoordinateResolver(resolver);
    return () => {
      if (provider.getCoordinateResolver() === resolver) {
        provider.setCoordinateResolver(null);
      }
    };
  }, [activeEditorView, fileId, projectId, yText, awareness]);

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex-1 min-h-0 h-full w-full overflow-hidden flex flex-col font-mono text-sm page-editor-view',
        className,
      )}
    />
  );
}

export default CodeMirrorView;
