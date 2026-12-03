'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check, History, SquarePen, X } from 'lucide-react';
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
  type EditorPatchItem,
  type MessageCodeActions,
  type SourceEntry,
  type SourceType,
} from '@/features/ai';
import { buildTurnPayload } from '@/features/ai/context/turn-payload';
import {
  ClarificationCard,
  findActiveClarification,
} from '@/features/ai/ui/parts/ClarificationCard';
import { EDITOR_SUGGESTIONS } from '@/features/editor/domain/ai/ai-prompts';
import {
  getLineContext,
  parseLatexStructure,
} from '@/features/editor/domain/latex/latex-structure';
import { diagnosticsCoordinator } from '@/features/editor/subsystems/diagnostics';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import {
  editorCommandBus,
  getActiveEditorEngine,
  usePageStore,
} from '@/features/editor/core';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { useEditorInstance } from '@/features/editor/core/hooks/useEditorInstance';
import { useAiChatActions } from '../hooks/useAiChatActions';

export default function AiTab() {
  const params = useParams<{
    projectId?: string;
    pageId?: string;
    draftId?: string;
  }>();

  const currentPageId = usePageStore((s) => s.currentPage?.id);
  const currentPageTitle = usePageStore((s) => s.currentPage?.title);
  const activeFilePage = usePageStore((s) => s.activeFilePage);
  const currentProjectId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, {
        projectId: params?.projectId,
        pageId: params?.pageId ?? params?.draftId,
      }).spaceId || null,
  );
  const activePageId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, {
        projectId: params?.projectId,
        pageId: params?.pageId ?? params?.draftId,
      }).rootPageId || null,
  );
  const { engine, getContent } = useEditorInstance();

  const activeFilename =
    activeFilePage?.title || currentPageTitle || 'document.tex';

  const { spaceId: workspaceSpaceId } = useActiveAiSpace(currentProjectId);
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
    mode: 'editor',
    onChatIdAssigned: (newChatId) => {
      setActiveChatId(newChatId);
    },
    onSessionNotFound: () => {
      setActiveChatId(null);
    },
  });

  const effectiveSpaceId = thread.spaceId ?? workspaceSpaceId;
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
  const [selectionContext, setSelectionContext] = useState<string | null>(null);
  const [selectionFileId, setSelectionFileId] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);
  const [pickerTab, setPickerTab] = useState<ContextTab | null>(null);
  const [pendingAutoSend, setPendingAutoSend] = useState<{
    prompt: string;
    selectedText?: string;
  } | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [appliedTurnKeys, setAppliedTurnKeys] = useState<Set<string>>(new Set());
  const [dismissedTurnKeys, setDismissedTurnKeys] = useState<Set<string>>(new Set());

  const {
    insertAtCursor,
    replaceSelection,
    proposeDiff,
    reviewEditorPatch,
    applyAllEditorPatches,
    copyCode,
  } = useAiChatActions({ engine, selectionFileId });

  const latestPatchesTurn = useMemo(() => {
    for (let i = thread.messages.length - 1; i >= 0; i--) {
      const msg = thread.messages[i];
      if (msg.role !== 'assistant') continue;

      for (const part of msg.parts || []) {
        if (part.type === 'widgets') {
          for (const w of part.widgets || []) {
            if (w.type === 'editor_patches' && w.patches && w.patches.length > 0) {
              return {
                turnKey: msg.id,
                patches: w.patches,
              };
            }
          }
        }
      }

      for (const w of msg.widgets || []) {
        if (w.type === 'editor_patches' && w.patches && w.patches.length > 0) {
          return {
            turnKey: msg.id,
            patches: w.patches,
          };
        }
      }
    }
    return null;
  }, [thread.messages]);

  const isPendingReview = useMemo(() => {
    if (
      !latestPatchesTurn ||
      appliedTurnKeys.has(latestPatchesTurn.turnKey) ||
      dismissedTurnKeys.has(latestPatchesTurn.turnKey)
    ) {
      return false;
    }
    // If all patches' searchText are already absent from the active document, the edit is already applied
    const activeEngine = engine ?? getActiveEditorEngine();
    const content = activeEngine?.getContent?.();
    if (typeof content === 'string' && content.length > 0) {
      const anyUnapplied = latestPatchesTurn.patches.some((p) => {
        const needle = p.searchText?.trim();
        return !needle || content.includes(needle);
      });
      if (!anyUnapplied) return false;
    }
    return true;
  }, [latestPatchesTurn, appliedTurnKeys, dismissedTurnKeys, engine]);

  const uniqueFiles = useMemo(() => {
    if (!latestPatchesTurn) return [];
    const map = new Map<
      string,
      { filePath: string; count: number; firstPatch: EditorPatchItem }
    >();
    for (const patch of latestPatchesTurn.patches) {
      const existing = map.get(patch.filePath);
      if (!existing) {
        map.set(patch.filePath, {
          filePath: patch.filePath,
          count: 1,
          firstPatch: patch,
        });
      } else {
        existing.count += 1;
      }
    }
    return Array.from(map.values());
  }, [latestPatchesTurn]);

  const handleApplyAllFromBar = useCallback(() => {
    if (!latestPatchesTurn) return;
    applyAllEditorPatches(latestPatchesTurn.patches);
    setAppliedTurnKeys((prev) => new Set(prev).add(latestPatchesTurn.turnKey));
    const targetEngine = engine ?? getActiveEditorEngine();
    targetEngine?.clearDiff?.();
  }, [latestPatchesTurn, applyAllEditorPatches, engine]);

  const handleDismissBar = useCallback(() => {
    if (!latestPatchesTurn) return;
    setDismissedTurnKeys((prev) => new Set(prev).add(latestPatchesTurn.turnKey));
    editorCommandBus.dispatch({ type: 'ai:reject-diff' });
    const targetEngine = engine ?? getActiveEditorEngine();
    targetEngine?.clearDiff?.();
  }, [latestPatchesTurn, engine]);

  useEffect(() => {
    if (!latestPatchesTurn) return;
    const turnKey = latestPatchesTurn.turnKey;
    const unsubAccept = editorCommandBus.subscribe('ai:accept-diff', () => {
      setAppliedTurnKeys((prev) => (prev.has(turnKey) ? prev : new Set(prev).add(turnKey)));
    });
    const unsubReject = editorCommandBus.subscribe('ai:reject-diff', () => {
      setDismissedTurnKeys((prev) => (prev.has(turnKey) ? prev : new Set(prev).add(turnKey)));
    });
    return () => {
      unsubAccept();
      unsubReject();
    };
  }, [latestPatchesTurn]);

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
      return;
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
    setSelectionContext(null);
    setSelectionFileId(null);
  }, [activePageId]);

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
          setSelectionContext(resolvedSelectedText);
          setSelectionFileId(currentFileId);
        }
        setPromptToFill('');
        setPendingAutoSend({
          prompt: cmd.initialPrompt,
          selectedText: resolvedSelectedText || undefined,
        });
        return;
      }

      if (resolvedSelectedText) {
        setSelectionContext(resolvedSelectedText);
        setSelectionFileId(currentFileId);
      }

      if (cmd?.initialPrompt) {
        setPromptToFill(cmd.initialPrompt);
        setDraftRevision((prev) => prev + 1);
      }
    });
  }, [engine, setHistoryView]);

  useEffect(() => {
    return editorCommandBus.subscribe('ai:diff-resolved', (cmd) => {
      if (cmd.action === 'accept') {
        setSelectionContext(null);
        setSelectionFileId(null);
      }
      if (latestPatchesTurn) {
        if (cmd.action === 'accept') {
          setAppliedTurnKeys((prev) => new Set(prev).add(latestPatchesTurn.turnKey));
        } else {
          setDismissedTurnKeys((prev) => new Set(prev).add(latestPatchesTurn.turnKey));
        }
      }
    });
  }, [latestPatchesTurn]);

  const handleSend = useCallback(
    async (
      rawText: string,
      overrides?: {
        spaceId?: string | null;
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

      const compileErrors = diagnosticsCoordinator
        .getDiagnosticsForFile(activeFilePath)
        .slice(0, 10)
        .map((d) => ({
          line: d.line,
          severity: d.severity,
          message: d.message,
          context: d.context,
        }));

      const targetSpaceId =
        overrides?.spaceId !== undefined ? overrides.spaceId : effectiveSpaceId;
      const selectionSnapshot = activeSelection;

      const payload = buildTurnPayload({
        mode: 'editor',
        chatId: activeChatId,
        spaceId: targetSpaceId,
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
        setSelectionContext(null);
        setSelectionFileId(null);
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
      activeChatId,
      activePageId,
    ],
  );

  // Consume auto-send Writing Tools actions from selection gutter pill
  useEffect(() => {
    if (pendingAutoSend && !thread.isStreaming) {
      const next = pendingAutoSend;
      setPendingAutoSend(null);
      void handleSend(next.prompt, {
        selectedText: next.selectedText,
      });
    }
  }, [pendingAutoSend, thread.isStreaming, handleSend]);

  // Consume external handoff prompts from Global AI store
  useEffect(() => {
    if (pendingPrompt && pendingPrompt.text && !thread.isStreaming) {
      const prompt = { ...pendingPrompt };
      setPendingPrompt(null);
      void handleSend(prompt.text, {
        isExternalHandoff: true,
        spaceId: prompt.spaceId ?? prompt.projectId,
        documentIds: prompt.documentIds,
        attachedFiles: prompt.attachedFiles,
        webSearchSites:
          prompt.webSearchSites || (prompt.webSearch ? ['*'] : undefined),
      });
    }
  }, [pendingPrompt, thread.isStreaming, setPendingPrompt, handleSend]);

  const startNewChat = useCallback(() => {
    threadPool.get(`draft:editor:${spaceKey}`)?.reset();
    setActiveChatId(null);
    setHistoryView(false);
    setSelectionContext(null);
    setSelectionFileId(null);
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

  return (
      <div
        role="region"
        aria-label="AI Assistant"
        className="flex flex-col h-full min-h-0 select-none overflow-hidden bg-background"
      >
        {isHistoryView ? (
          <header className="flex h-10 items-center justify-between px-3 border-b border-border bg-transparent shrink-0 select-none">
            <div className="flex items-center gap-1.5 min-w-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setHistoryView(false)}
                    className="relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
                    aria-label="Back to chat"
                  >
                    <ArrowLeft className="size-4 shrink-0 text-foreground" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={4}>
                  Back to chat
                </TooltipContent>
              </Tooltip>
              <span className="text-13 font-semibold text-foreground tracking-tight truncate">
                Chat history
              </span>
            </div>
          </header>
        ) : (
          <header className="flex h-10 items-center justify-between px-3 border-b border-border bg-transparent shrink-0 select-none">
            <span className="text-13 font-semibold text-foreground tracking-tight truncate">
              AI Assistant
            </span>

            <div className="flex items-center gap-0.5 shrink-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={startNewChat}
                    className="relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
                    aria-label="New chat"
                  >
                    <SquarePen className="size-3.5 shrink-0 text-foreground" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={4}>
                  New chat
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={toggleHistoryView}
                    className="relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
                    aria-label="Chat history"
                  >
                    <History className="size-3.5 shrink-0 text-foreground" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={4}>
                  Chat history
                </TooltipContent>
              </Tooltip>
            </div>
          </header>
        )}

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
              onResumeHitl={(decisions) =>
                void thread.resume(decisions, effectiveSpaceId)
              }
              dockActiveClarification={Boolean(activeClarification)}
              onRetry={() => void thread.retry()}
              onUndoMessage={handleUndoMessage}
              onReviewEditorPatch={reviewEditorPatch}
              codeActions={codeActions}
            />

            {isPendingReview && latestPatchesTurn && (
              <div
                role="region"
                aria-label="Pending file changes"
                className="mx-3 mb-1 px-2.5 py-1.5 rounded-md border border-border bg-card flex items-center justify-between gap-2 text-xs select-none shrink-0"
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto no-scrollbar">
                  <span className="font-medium text-foreground/80 shrink-0 text-11">
                    Changes:
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {uniqueFiles.map((file) => (
                      <button
                        key={file.filePath}
                        type="button"
                        onClick={() => reviewEditorPatch(file.firstPatch)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-background border border-border text-foreground hover:border-foreground/30 hover:bg-muted/60 transition-colors cursor-pointer font-mono text-11"
                        title={`Review diff in ${file.filePath}`}
                      >
                        <span className="truncate max-w-[130px]">{file.filePath}</span>
                        {file.count > 1 && (
                          <span className="text-10 text-muted-foreground font-sans">
                            ({file.count})
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleDismissBar}
                    className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    title="Dismiss changes"
                    aria-label="Dismiss changes"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleApplyAllFromBar}
                    className="flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    title="Apply all changes"
                    aria-label="Apply all changes"
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {activeClarification && (
              <div className="px-3 pb-1.5 shrink-0">
                <ClarificationCard
                  interruptId={activeClarification.interruptId}
                  questions={activeClarification.questions}
                  status={activeClarification.status}
                  compact
                  onResume={(decisions) =>
                    void thread.resume(decisions, effectiveSpaceId)
                  }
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
              sources={turnCtx.sources}
              uploadingFiles={turnCtx.uploadingFiles}
              isUploading={turnCtx.isUploading}
              onUploadFiles={turnCtx.uploadFiles}
              onRemoveSource={turnCtx.removeSource}
              onToggleSource={turnCtx.toggleSource}
              onOpenPicker={setPickerTab}
              webSearchEnabled={turnCtx.webSearchEnabled}
              webSearchSites={turnCtx.webSearchSites}
              onWebSearchChange={turnCtx.setWebSearchEnabled}
              onWebSearchSitesChange={turnCtx.setWebSearchSites}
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
                setSelectionContext(null);
                setSelectionFileId(null);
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
