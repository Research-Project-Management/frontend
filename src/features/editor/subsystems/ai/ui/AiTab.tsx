'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  CompanionHistory,
  CompanionMessages,
  Composer,
  ContextPicker,
  threadPool,
  useActiveAiSpace,
  toCompanionSpaceKey,
  useAiCompanionStore,
  useAiThread,
  useTurnContext,
  useUndoToMessage,
  type ContextTab,
  type MessageCodeActions,
  type SourceEntry,
  type SourceType,
} from '@/features/ai';
import type { SpaceType } from '@/shared/types/space.types';
import { buildTurnPayload } from '@/features/ai/context/turn-payload';
import {
  ClarificationCard,
  findActiveClarification,
} from '@/features/ai/ui/parts/ClarificationCard';
import {
  HitlApprovalPart,
  findActiveHitlApproval,
} from '@/features/ai/ui/parts/HitlApprovalPart';
import { EDITOR_SUGGESTIONS } from '@/features/editor/domain/ai/ai-prompts';
import {
  getLineContext,
  parseLatexStructure,
} from '@/features/editor/domain/latex/latex-structure';
import { diagnosticsCoordinator } from '@/features/editor/core/diagnostics';
import {
  editorCommandBus,
  usePageStore,
} from '@/features/editor/core';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { useAiPatchReview } from '../hooks/useAiPatchReview';
import { AiPendingChangesBar } from './AiPendingChangesBar';
import { AiTabHeader } from './AiTabHeader';
import { useEditorInstance } from '@/features/editor/core/hooks/useEditorInstance';
import { useAiChatActions } from '../hooks/useAiChatActions';

export default function AiTab() {
  const params = useParams<{
    spaceId?: string;
    pageId?: string;
    draftId?: string;
  }>();

  const currentPageId = usePageStore((s) => s.currentPage?.id);
  const currentPageTitle = usePageStore((s) => s.currentPage?.title);
  const activeFilePage = usePageStore((s) => s.activeFilePage);
  const currentProjectId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, {
        spaceId: params?.spaceId,
        pageId: params?.pageId ?? params?.draftId,
      }).spaceId || null,
  );
  const activePageId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, {
        spaceId: params?.spaceId,
        pageId: params?.pageId ?? params?.draftId,
      }).rootPageId || null,
  );
  const { engine, getContent } = useEditorInstance();

  const activeFilename =
    activeFilePage?.title || currentPageTitle || 'document.tex';

  const {
    spaceId: workspaceSpaceId,
    spaceType: workspaceSpaceType,
  } = useActiveAiSpace(currentProjectId);
  const spaceKey = toCompanionSpaceKey(workspaceSpaceId);

  const activeChatId = useAiCompanionStore((s) => s.activeChatBySpace[spaceKey] ?? null);
  const setActiveChatIdForSpace = useAiCompanionStore((s) => s.setActiveChatIdForSpace);
  const isHistoryView = useAiCompanionStore((s) => s.isHistoryView);
  const toggleHistoryView = useAiCompanionStore((s) => s.toggleHistoryView);
  const setHistoryView = useAiCompanionStore((s) => s.setHistoryView);
  const pendingPrompt = useAiCompanionStore((s) => s.pendingPrompt);
  const setPendingPrompt = useAiCompanionStore((s) => s.setPendingPrompt);
  const setActiveChatId = useCallback(
    (id: string | null) => {
      setActiveChatIdForSpace(workspaceSpaceId, id);
    },
    [workspaceSpaceId, setActiveChatIdForSpace],
  );

  const threadKey = activeChatId || `draft:editor:${spaceKey}`;
  const thread = useAiThread({
    threadKey,
    chatId: activeChatId,
    spaceId: workspaceSpaceId,
    spaceType: workspaceSpaceType,
    mode: 'editor',
    onChatIdAssigned: (newChatId) => {
      setActiveChatId(newChatId);
    },
    onSessionNotFound: () => {
      setActiveChatId(null);
    },
  });

  const effectiveSpaceId = thread.spaceId ?? workspaceSpaceId;
  const effectiveSpaceType = thread.spaceId
    ? thread.spaceType
    : workspaceSpaceType;
  const turnCtx = useTurnContext({ spaceId: effectiveSpaceId });

  const [promptToFill, setPromptToFill] = useState('');
  const [draftRevision, setDraftRevision] = useState(0);
  const handleUndoMessage = useUndoToMessage({
    messages: thread.messages,
    chatId: activeChatId,
    spaceId: effectiveSpaceId,
    trimMessages: thread.trimMessages,
    resetThread: thread.reset,
    onSessionReset: () => setActiveChatId(null),
    onRestorePrompt: useCallback((p: string) => {
      setPromptToFill(p);
      setDraftRevision((rev) => rev + 1);
    }, []),
  });
  const [selectionState, setSelectionState] = useState<{
    pageId: string | null;
    fileId: string | null;
    context: string | null;
  }>({ pageId: null, fileId: null, context: null });
  const selectionContext =
    selectionState.pageId === activePageId ? selectionState.context : null;
  const selectionFileId =
    selectionState.pageId === activePageId ? selectionState.fileId : null;
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);
  const [pickerTab, setPickerTab] = useState<ContextTab | null>(null);
  const [pendingAutoSend, setPendingAutoSend] = useState<{
    prompt: string;
    selectedText?: string;
  } | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const {
    insertAtCursor,
    replaceSelection,
    proposeDiff,
    reviewEditorPatch,
    applyAllEditorPatches,
    copyCode,
  } = useAiChatActions({ engine, selectionFileId });

  const {
    latestPatchesTurn,
    isPendingReview,
    uniqueFiles,
    handleApplyAllFromBar,
    handleDismissBar,
    markFileResolved,
  } = useAiPatchReview({
    messages: thread.messages,
    engine,
    applyAllEditorPatches,
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const scrollRafRef = useRef<number | null>(null);
  const messageCount = thread.messages.length;
  const lastMessageContentLen = thread.messages[messageCount - 1]?.content?.length ?? 0;

  useEffect(() => {
    if (messageCount === 0 && !thread.isStreaming && lastMessageContentLen === 0) {
      return undefined;
    }
    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
        messagesEndRef.current.scrollIntoView({ behavior: 'auto' });
      }
    });
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [messageCount, lastMessageContentLen, thread.isStreaming]);

  useEffect(() => {
    return editorCommandBus.subscribe('sidebar:open-ai-panel', (cmd) => {
      setHistoryView(false);
      const currentFileId = resolveEditorScopeFromState(usePageStore.getState()).activeFileId;

      const resolvedSelectedText = cmd?.selectedText?.trim()
        ? cmd.selectedText
        : engine?.getSelectedText?.().trim()
          ? engine.getSelectedText()
          : '';

      if (cmd?.autoSend && cmd?.initialPrompt) {
        if (resolvedSelectedText) {
          setSelectionState({
            pageId: activePageId,
            fileId: currentFileId,
            context: resolvedSelectedText,
          });
        }
        setPromptToFill('');
        setPendingAutoSend({
          prompt: cmd.initialPrompt,
          selectedText: resolvedSelectedText || undefined,
        });
        return;
      }

      if (resolvedSelectedText) {
        setSelectionState({
          pageId: activePageId,
          fileId: currentFileId,
          context: resolvedSelectedText,
        });
      }

      if (cmd?.initialPrompt) {
        setPromptToFill(cmd.initialPrompt);
        setDraftRevision((prev) => prev + 1);
      }
    });
  }, [engine, setHistoryView, activePageId]);

  useEffect(() => {
    return editorCommandBus.subscribe('ai:diff-resolved', (cmd) => {
      if (cmd.action === 'accept') {
        setSelectionState({ pageId: null, fileId: null, context: null });
      }
      if (latestPatchesTurn) {
        const activeFile =
          usePageStore.getState().getActiveDocument()?.path ||
          latestPatchesTurn.patches[0]?.filePath;
        markFileResolved(latestPatchesTurn.turnKey, activeFile);
      }
    });
  }, [latestPatchesTurn, markFileResolved]);

  const handleSend = useCallback(
    async (
      rawText: string,
      overrides?: {
        spaceId?: string | null;
        spaceType?: SpaceType;
        webSearchSites?: string[] | null;
        documentIds?: string[] | null;
        attachedFiles?: Array<{
          id: string;
          name: string;
          size?: number;
          type?: string;
          sourceType?: SourceType;
          hasPdf?: boolean;
          itemId?: string;
          fileId?: string;
        }>;
        selectedText?: string;
        isExternalHandoff?: boolean;
      },
    ) => {
      if (thread.isStreaming) return;

      const trimmed = rawText.trim();
      const extraSources: SourceEntry[] = [];
      if (overrides?.attachedFiles?.length) {
        for (const f of overrides.attachedFiles) {
          extraSources.push({
            id: f.id,
            name: f.name,
            size: f.size,
            enabled: true,
            sourceType: f.sourceType || 'upload',
            ...(f.itemId ? { itemId: f.itemId } : {}),
            ...(f.fileId ? { fileId: f.fileId } : {}),
            ...(f.hasPdf !== undefined ? { hasPdf: f.hasPdf } : {}),
          });
        }
      } else {
        for (const s of turnCtx.sources) {
          if (s.enabled) extraSources.push(s);
        }
      }

      const activeSelection = overrides?.selectedText ?? selectionContext;

      if (!trimmed && !activeSelection && extraSources.length === 0) return;

      let displayContent = trimmed;
      if (activeSelection && !overrides?.isExternalHandoff) {
        const quotePrefix = `> ${activeSelection.slice(0, 100).replace(/\n/g, ' ')}${
          activeSelection.length > 100 ? '...' : ''
        }`;
        displayContent = trimmed
          ? `${quotePrefix}\n\n${trimmed}`
          : `${quotePrefix}\n\nExplain or help improve this LaTeX selection.`;
      }

      const activeFileId = activeFilePage?.id || currentPageId || null;
      const activeFilePath = (
        activeFilePage?.path ||
        activeFilePage?.title ||
        currentPageTitle ||
        'document.tex'
      ).replace(/^\/+/, '');
      const fileContent = getContent();
      const selRange = engine?.getSelection?.() ?? null;
      const cursorPos = engine?.getCursorPosition?.() ?? null;
      const lines = fileContent ? fileContent.split('\n') : [];
      const anchorLine = selRange?.startLine ?? cursorPos?.line ?? 1;
      const contextBefore =
        lines.length > 0 && anchorLine > 1
          ? lines.slice(Math.max(0, anchorLine - 41), anchorLine - 1).join('\n')
          : undefined;
      const contextAfter =
        lines.length > 0 && anchorLine <= lines.length
          ? lines
              .slice(
                selRange?.endLine ?? anchorLine,
                Math.min(lines.length, (selRange?.endLine ?? anchorLine) + 40),
              )
              .join('\n')
          : undefined;
      const cursorContext =
        lines.length > 0 && cursorPos?.line
          ? lines
              .slice(
                Math.max(0, cursorPos.line - 6),
                Math.min(lines.length, cursorPos.line + 5),
              )
              .join('\n')
          : undefined;

      const structure = parseLatexStructure(fileContent);
      const { section: currentSection, environment: currentEnvironment } =
        getLineContext(anchorLine, structure);
      const structureSummary =
        structure.sections.length > 0
          ? structure.sections
              .slice(0, 30)
              .map((s) => `L${s.startLine}: \\${s.level}{${s.title}}`)
              .join('\n')
          : undefined;

      const rawDiagnostics = diagnosticsCoordinator.getDiagnosticsForFile(activeFilePath);
      const seenDiagnosticKeys = new Set<string>();
      const compileErrors = [...rawDiagnostics]
        .sort((a, b) => (a.severity === 'error' ? 0 : 1) - (b.severity === 'error' ? 0 : 1))
        .filter((d) => {
          const key = `${d.severity}:${d.message.trim()}`;
          if (seenDiagnosticKeys.has(key)) return false;
          seenDiagnosticKeys.add(key);
          return true;
        })
        .slice(0, 10)
        .map((d) => ({
          line: d.line,
          severity: d.severity,
          message: d.message,
          context: d.context,
        }));

      const targetSpaceId =
        overrides?.spaceId !== undefined ? overrides.spaceId : effectiveSpaceId;
      const targetSpaceType = overrides?.spaceType ?? effectiveSpaceType;
      const selectionSnapshot = activeSelection;

      const payload = buildTurnPayload({
        mode: 'editor',
        chatId: activeChatId,
        spaceId: targetSpaceId,
        spaceType: targetSpaceType,
        activeModule: 'writing',
        sources: extraSources,
        extraDocumentIds: overrides?.documentIds,
        webSearchEnabled: turnCtx.webSearchEnabled,
        webSearchSites: turnCtx.webSearchSites,
        webSearchSitesOverride: overrides?.webSearchSites,
        editor: {
          pageId: activePageId,
          activeFileId,
          activeFilePath,
          filename: activeFilename,
          fileContent,
          cursorLine: cursorPos?.line ?? undefined,
          cursorColumn: cursorPos?.column ?? undefined,
          cursorContext,
          selection: selectionSnapshot ?? undefined,
          selectionStartLine: selRange?.startLine ?? undefined,
          selectionEndLine: selRange?.endLine ?? undefined,
          selectionStartColumn: selRange?.startColumn ?? undefined,
          selectionEndColumn: selRange?.endColumn ?? undefined,
          contextBefore,
          contextAfter,
          currentSection,
          currentEnvironment,
          documentStructureSummary: structureSummary,
          compileErrors: compileErrors.length > 0 ? compileErrors : undefined,
        },
      });

      if (!overrides?.isExternalHandoff) {
        setSelectionState({ pageId: null, fileId: null, context: null });
        setPromptToFill('');
        turnCtx.clearSources();
      }

      await thread.send(displayContent, payload);
    },
    [
      thread,
      turnCtx,
      selectionContext,
      activeFilePage,
      currentPageId,
      currentPageTitle,
      activeFilename,
      getContent,
      engine,
      effectiveSpaceId,
      effectiveSpaceType,
      activeChatId,
      activePageId,
    ],
  );

  // Consume auto-send Writing Tools actions from selection gutter pill
  useEffect(() => {
    if (pendingAutoSend && !thread.isStreaming) {
      const next = pendingAutoSend;
      queueMicrotask(() => {
        setPendingAutoSend(null);
        void handleSend(next.prompt, {
          selectedText: next.selectedText,
        });
      });
    }
  }, [pendingAutoSend, thread.isStreaming, handleSend]);

  // Consume external handoff prompts from Global AI store
  useEffect(() => {
    if (pendingPrompt && pendingPrompt.text && !thread.isStreaming) {
      const prompt = { ...pendingPrompt };
      queueMicrotask(() => {
        setPendingPrompt(null);
        void handleSend(prompt.text, {
          isExternalHandoff: true,
          spaceId: prompt.spaceId,
          spaceType: prompt.spaceType,
          documentIds: prompt.documentIds,
          attachedFiles: prompt.attachedFiles,
          webSearchSites:
            prompt.webSearchSites || (prompt.webSearch ? ['*'] : undefined),
        });
      });
    }
  }, [pendingPrompt, thread.isStreaming, setPendingPrompt, handleSend]);

  const startNewChat = useCallback(() => {
    threadPool.get(`draft:editor:${spaceKey}`)?.reset();
    setActiveChatId(null);
    setHistoryView(false);
    setSelectionState({ pageId: null, fileId: null, context: null });
    setPromptToFill('');
  }, [spaceKey, setActiveChatId, setHistoryView]);

  const handleCopyCode = useCallback(
    async (code: string, blockId: string) => {
      await copyCode(code);
      setCopiedIndex(blockId);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedIndex(null);
      }, 2000);
    },
    [copyCode],
  );

  const hasSelectionForReply = Boolean(
    selectionContext || engine?.getSelectedText?.().trim(),
  );

  const codeActions = useMemo<MessageCodeActions>(
    () => ({
      hasSelection: hasSelectionForReply,
      copiedBlockId: copiedIndex,
      onCopyCode: (code, blockId) => void handleCopyCode(code, blockId),
      onInsertAtCursor: insertAtCursor,
      onProposeDiff: proposeDiff,
      onReplaceSelection: replaceSelection,
    }),
    [
      hasSelectionForReply,
      copiedIndex,
      handleCopyCode,
      insertAtCursor,
      proposeDiff,
      replaceSelection,
    ],
  );

  const selectedIdSet = useMemo(
    () => new Set(turnCtx.sources.map((s) => s.id)),
    [turnCtx.sources],
  );

  const activeClarification = useMemo(
    () => findActiveClarification(thread.messages),
    [thread.messages],
  );
  const activeHitlApproval = useMemo(
    () => findActiveHitlApproval(thread.messages),
    [thread.messages],
  );

  return (
      <div
        role="region"
        aria-label="AI Assistant"
        className="flex flex-col h-full min-h-0 select-none overflow-hidden bg-background"
      >
        <AiTabHeader
          isHistoryView={isHistoryView}
          onBackToChat={() => setHistoryView(false)}
          onStartNewChat={startNewChat}
          onToggleHistoryView={toggleHistoryView}
        />

        {isHistoryView ? (
          <CompanionHistory
            currentSpaceId={effectiveSpaceId}
            onNewChat={startNewChat}
          />
        ) : (
          <>
            <CompanionMessages
              messages={thread.messages}
              isStreaming={thread.isStreaming}
              isLoadingHistory={thread.isLoadingHistory}
              activeAgent={thread.activeAgent}
              error={thread.error}
              messagesEndRef={messagesEndRef}
              scrollContainerRef={scrollContainerRef}
              suggestions={EDITOR_SUGGESTIONS}
              suggestionsTitle="Suggestions"
              onSelectPrompt={(prompt) => void handleSend(prompt)}
              onResumeHitl={(decisions) => void thread.resume(decisions)}
              dockActiveClarification={Boolean(activeClarification || activeHitlApproval)}
              onRetry={() => void thread.retry()}
              onUndoMessage={handleUndoMessage}
              onReviewEditorPatch={reviewEditorPatch}
              codeActions={codeActions}
            />

            {isPendingReview && latestPatchesTurn && uniqueFiles.length > 1 && (
              <AiPendingChangesBar
                uniqueFiles={uniqueFiles}
                onReviewPatch={reviewEditorPatch}
                onDismiss={handleDismissBar}
                onApplyAll={handleApplyAllFromBar}
              />
            )}

            {activeClarification && (
              <div className="px-3 pb-1.5 shrink-0">
                <ClarificationCard
                  interruptId={activeClarification.interruptId}
                  questions={activeClarification.questions}
                  status={activeClarification.status}
                  compact
                  onResume={(decisions) => void thread.resume(decisions)}
                />
              </div>
            )}

            {!activeClarification && activeHitlApproval && (
              <div className="px-3 pb-1.5 shrink-0">
                <HitlApprovalPart
                  part={activeHitlApproval}
                  compact
                  onResume={(decisions) => void thread.resume(decisions)}
                />
              </div>
            )}

            <Composer
              variant="companion"
              className="px-3 pb-2.5 pt-1.5 bg-background"
              placeholder={
                selectionContext
                  ? 'Ask about the selected text…'
                  : 'Ask about this page or LaTeX…'
              }
              showDisclaimer
              initialValue={promptToFill}
              draftRevision={draftRevision}
              {...turnCtx.composerContextProps}
              onOpenPicker={setPickerTab}
              quotedPassage={
                selectionContext
                  ? {
                      text: selectionContext,
                      label: activeFilename
                        ? `Selected LaTeX • ${activeFilename}`
                        : 'Selected LaTeX',
                    }
                  : null
              }
              onClearQuotedPassage={() => {
                setSelectionState({ pageId: null, fileId: null, context: null });
              }}
              isStreaming={thread.isStreaming}
              onSend={(text) => handleSend(text)}
              onStop={() => void thread.stop()}
            />
          </>
        )}

        <ContextPicker
          open={Boolean(pickerTab)}
          onOpenChange={(open) => !open && setPickerTab(null)}
          initialTab={pickerTab ?? 'library'}
          spaceId={effectiveSpaceId}
          selectedIds={selectedIdSet}
          onSelect={(entries) => turnCtx.addSources(entries)}
        />
      </div>
  );
}
