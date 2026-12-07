'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import { cn } from '@/shared/lib/utils';
import { useReaderStore } from '@/features/library/subsystems/reader/core/reader.store';
import {
  EXPERIMENTS_COMPANION_SUGGESTIONS,
  isExperimentsPathname,
} from '../../context/experiments';
import { useActiveAiSpace } from '../../context/space';
import type { ContextTab } from '../../context/source.port';
import { useTurnContext } from '../../context/use-context';
import { threadPool } from '../../engine/pool';
import { toCompanionSpaceKey, useAiCompanionStore } from '../../engine/shell';
import { useAiThread } from '../../engine/use-thread';
import { useUndoToMessage } from '../../engine/turn-rewind';
import type { HitlDecision } from '../../types/message';
import { Composer, MAX_READER_SCOPE_DOCS } from '../composer/Composer';
import { ContextPicker } from '../context/ContextPicker';
import {
  ClarificationCard,
  findActiveClarification,
} from '../parts/ClarificationCard';
import { CompanionDrawerHeader } from './CompanionDrawerHeader';
import { CompanionHistory } from './CompanionHistory';
import { CompanionMessages } from './CompanionMessages';
import { useCompanionSend } from './use-companion-send';
import {
  MIN_DRAWER_WIDTH,
  useDrawerResize,
} from './use-drawer-resize';

function CompanionDrawerInner() {
  const pathname = usePathname();
  const isPaperReader = Boolean(pathname?.includes('/library/papers/'));
  const isExperimentsRoute = isExperimentsPathname(pathname);

  const readerTabs = useReaderStore((s) => s.tabs);
  const readerActiveTabId = useReaderStore((s) => s.activeTabId);

  const openReaderPapers = useMemo(
    () =>
      readerTabs
        .filter((t) => t.type === 'paper' && t.id && t.id !== 'library')
        .map((t) => ({ id: t.id, title: t.title || 'Untitled Document' })),
    [readerTabs],
  );

  const readerPaper = useMemo(() => {
    const active = openReaderPapers.find((p) => p.id === readerActiveTabId);
    return active ?? openReaderPapers[0] ?? null;
  }, [openReaderPapers, readerActiveTabId]);

  const { spaceId: activeSpaceId } = useActiveAiSpace();
  const spaceKey = toCompanionSpaceKey(activeSpaceId);

  const {
    setOpen,
    width,
    setWidth,
    isHistoryView,
    toggleHistoryView,
    setHistoryView,
    activeChatId,
    setActiveChatIdForSpace,
    pendingPrompt,
    setPendingPrompt,
    quotedPassage,
    setQuotedPassage,
  } = useAiCompanionStore(
    useShallow((s) => ({
      setOpen: s.setOpen,
      width: s.width,
      setWidth: s.setWidth,
      isHistoryView: s.isHistoryView,
      toggleHistoryView: s.toggleHistoryView,
      setHistoryView: s.setHistoryView,
      activeChatId: s.activeChatBySpace[spaceKey] ?? null,
      setActiveChatIdForSpace: s.setActiveChatIdForSpace,
      pendingPrompt: s.pendingPrompt,
      setPendingPrompt: s.setPendingPrompt,
      quotedPassage: s.quotedPassage,
      setQuotedPassage: s.setQuotedPassage,
    })),
  );

  const setActiveChatId = useCallback(
    (id: string | null) => {
      setActiveChatIdForSpace(activeSpaceId, id);
    },
    [activeSpaceId, setActiveChatIdForSpace],
  );

  const [selectedReaderPaperIds, setSelectedReaderPaperIds] = useState<string[]>(
    () => (readerPaper?.id ? [readerPaper.id] : []),
  );
  const [pickerTab, setPickerTab] = useState<ContextTab | null>(null);
  const [promptToFill, setPromptToFill] = useState('');
  const [draftRevision, setDraftRevision] = useState(0);

  const handleSelectPrompt = useCallback((prompt: string) => {
    setPromptToFill(prompt);
    setDraftRevision((rev) => rev + 1);
  }, []);

  const draftThreadKey = `draft:companion:${spaceKey}`;
  const threadKey = activeChatId || draftThreadKey;
  const thread = useAiThread({
    threadKey,
    chatId: activeChatId,
    spaceId: activeSpaceId,
    mode: 'chat',
    onChatIdAssigned: (newChatId) => {
      setActiveChatId(newChatId);
    },
    onSessionNotFound: () => {
      setActiveChatId(null);
    },
  });

  const turnCtx = useTurnContext({ spaceId: activeSpaceId });
  const clearTurnSources = turnCtx.clearSources;

  useEffect(() => {
    if (!isPaperReader || !readerPaper?.id || thread.messages.length > 0) return;
    setSelectedReaderPaperIds([readerPaper.id]);
  }, [isPaperReader, readerPaper?.id, thread.messages.length]);

  useEffect(() => {
    if (
      !isPaperReader ||
      thread.messages.length > 0 ||
      openReaderPapers.length === 0
    ) {
      return;
    }
    const openIdSet = new Set(openReaderPapers.map((p) => p.id));
    setSelectedReaderPaperIds((prev) => {
      const filtered = prev.filter(
        (id) => id === readerPaper?.id || openIdSet.has(id),
      );
      if (filtered.length > 0) {
        return filtered.length === prev.length ? prev : filtered;
      }
      return readerPaper?.id ? [readerPaper.id] : [];
    });
  }, [isPaperReader, openReaderPapers, readerPaper?.id, thread.messages.length]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || thread.messages.length === 0) return;
    if (scrollRafRef.current !== null) return;

    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = scrollContainerRef.current;
      if (!container) return;
      const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight <= 160;
      if (nearBottom || !thread.isStreaming) {
        container.scrollTop = container.scrollHeight;
      }
    });
  }, [thread.messages, thread.isStreaming]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleSend = useCompanionSend({
    pathname,
    isStreaming: thread.isStreaming,
    send: thread.send,
    activeSpaceId,
    activeChatId,
    isPaperReader,
    readerPaper,
    openReaderPapers,
    selectedReaderPaperIds,
    sources: turnCtx.sources,
    webSearchEnabled: turnCtx.webSearchEnabled,
    webSearchSites: turnCtx.webSearchSites,
    clearTurnSources,
    quotedPassage,
    setQuotedPassage,
    setPromptToFill,
    pendingPrompt,
    setPendingPrompt,
  });

  const { resume: resumeThread, retry: retryThread } = thread;

  const handleRestoreAttachments = useCallback(
    (attachments: readonly { id: string; name: string; size?: number; sourceType?: string }[]) => {
      turnCtx.addSources(
        attachments.map((a) => ({
          id: a.id,
          name: a.name,
          size: a.size,
          enabled: true,
          sourceType:
            a.sourceType === 'library' || a.sourceType === 'paper'
              ? a.sourceType
              : 'upload',
        })),
      );
    },
    [turnCtx],
  );

  const handleUndoMessage = useUndoToMessage({
    messages: thread.messages,
    chatId: activeChatId,
    spaceId: activeSpaceId,
    trimMessages: thread.trimMessages,
    resetThread: thread.reset,
    onSessionReset: () => setActiveChatId(null),
    onRestorePrompt: handleSelectPrompt,
    onRestoreAttachments: handleRestoreAttachments,
  });

  const handleResumeHitl = useCallback(
    (decisions: HitlDecision[]) => {
      void resumeThread(decisions, activeSpaceId);
    },
    [resumeThread, activeSpaceId],
  );

  const handleRetry = useCallback(() => {
    void retryThread();
  }, [retryThread]);

  const startNewChat = useCallback(() => {
    threadPool.get(draftThreadKey)?.reset();
    setActiveChatId(null);
    setHistoryView(false);
    setPromptToFill('');
    clearTurnSources();
    setSelectedReaderPaperIds(
      isPaperReader && readerPaper?.id ? [readerPaper.id] : [],
    );
  }, [
    draftThreadKey,
    setActiveChatId,
    setHistoryView,
    clearTurnSources,
    isPaperReader,
    readerPaper?.id,
  ]);

  const activeTabDriftPaper = useMemo(() => {
    if (!isPaperReader || !readerPaper?.id || thread.messages.length === 0) {
      return null;
    }
    const isInScope =
      selectedReaderPaperIds.includes(readerPaper.id) ||
      turnCtx.sources.some((s) => s.enabled && s.id === readerPaper.id);
    return isInScope ? null : readerPaper;
  }, [
    isPaperReader,
    readerPaper,
    thread.messages.length,
    selectedReaderPaperIds,
    turnCtx.sources,
  ]);

  const handleAddDriftPaperToChat = useCallback(() => {
    if (!readerPaper?.id) return;
    setSelectedReaderPaperIds((prev) => {
      if (prev.includes(readerPaper.id)) return prev;
      const extraCount = turnCtx.sources.filter(
        (s) => s.enabled && !prev.includes(s.id),
      ).length;
      if (prev.length + extraCount >= MAX_READER_SCOPE_DOCS) return prev;
      return [...prev, readerPaper.id];
    });
  }, [readerPaper?.id, turnCtx.sources]);

  const handleNewChatForDriftPaper = useCallback(() => {
    startNewChat();
  }, [startNewChat]);

  const {
    isResizing,
    isDocked,
    maxWidth,
    currentWidth,
    handlePointerDown,
    resetWidth,
  } = useDrawerResize({ width, setWidth, setOpen });

  const selectedIdSet = useMemo(
    () =>
      new Set([
        ...(isPaperReader ? selectedReaderPaperIds : []),
        ...turnCtx.sources.map((s) => s.id),
      ]),
    [isPaperReader, selectedReaderPaperIds, turnCtx.sources],
  );

  const activeClarification = useMemo(
    () => findActiveClarification(thread.messages),
    [thread.messages],
  );

  return (
    <>
      <div
        onClick={() => setOpen(false)}
        className="fixed inset-0 z-40 bg-black/40 xl:hidden animate-in fade-in duration-150 motion-reduce:animate-none"
        aria-hidden="true"
      />

      {isResizing && (
        <div
          className="fixed inset-0 z-50 cursor-col-resize select-none pointer-events-auto"
          style={{ userSelect: 'none', cursor: 'col-resize' }}
        />
      )}

      <aside
        style={isDocked ? { width: `${currentWidth}px` } : undefined}
        aria-label="AI Assistant Companion Sidebar"
        className={cn(
          'flex flex-col bg-background relative pb-[env(safe-area-inset-bottom)]',
          'fixed inset-y-0 right-0 z-50 w-full sm:w-[400px] max-w-[100vw] h-dvh max-h-dvh shadow-raised-200 border-l border-border animate-in slide-in-from-right duration-200 motion-reduce:animate-none motion-reduce:transform-none overflow-hidden',
          isPaperReader
            ? 'xl:relative xl:inset-auto xl:z-auto xl:order-3 xl:w-[380px] xl:h-full xl:max-h-none xl:max-w-none xl:shrink-0 xl:pb-0 xl:rounded-none xl:border-y-0 xl:border-r-0 xl:border-l xl:border-border xl:shadow-none xl:animate-none xl:overflow-visible'
            : 'xl:relative xl:inset-auto xl:z-auto xl:order-3 xl:w-[380px] xl:h-auto xl:max-h-none xl:self-stretch xl:max-w-none xl:shrink-0 xl:pb-0 xl:rounded-md xl:border xl:border-border xl:mr-2 xl:mb-2 xl:shadow-none xl:animate-none xl:overflow-visible',
          isResizing && 'transition-none select-none',
        )}
      >
        {/* Resizer handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-valuenow={currentWidth}
          aria-valuemin={MIN_DRAWER_WIDTH}
          aria-valuemax={maxWidth}
          aria-label="Drag to resize, double-click to reset (380px)"
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onDoubleClick={resetWidth}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setWidth(Math.min(maxWidth, width + 20));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              setWidth(Math.max(MIN_DRAWER_WIDTH, width - 20));
            } else if (e.key === 'Home') {
              e.preventDefault();
              setWidth(MIN_DRAWER_WIDTH);
            } else if (e.key === 'End') {
              e.preventDefault();
              setWidth(maxWidth);
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              resetWidth();
            }
          }}
          className={cn(
            'hidden xl:flex absolute -left-1.5 top-0 bottom-0 w-3 cursor-col-resize touch-none items-center justify-center z-30 select-none group focus-visible:outline-none before:absolute before:-inset-x-2 [@media(pointer:fine)]:before:hidden',
            isResizing && 'pointer-events-auto',
          )}
        >
          <div
            className={cn(
              'w-0.5 h-full transition-colors duration-150 bg-transparent group-hover:bg-foreground/30',
              isResizing && 'bg-foreground/50',
            )}
          />
        </div>

        <div className="flex flex-col h-full w-full min-h-0 overflow-hidden rounded-[inherit]">
          <CompanionDrawerHeader
            isHistoryView={isHistoryView}
            isPaperReader={isPaperReader}
            activeChatId={activeChatId}
            onBackFromHistory={() => setHistoryView(false)}
            onStartNewChat={startNewChat}
            onToggleHistoryView={toggleHistoryView}
            onClose={() => setOpen(false)}
          />

          {isHistoryView ? (
            <CompanionHistory
              currentSpaceId={activeSpaceId}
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
                onSelectPrompt={handleSelectPrompt}
                onResumeHitl={handleResumeHitl}
                dockActiveClarification={Boolean(activeClarification)}
                onRetry={handleRetry}
                onUndoMessage={handleUndoMessage}
                isReaderContext={isPaperReader}
                suggestions={isExperimentsRoute ? EXPERIMENTS_COMPANION_SUGGESTIONS : undefined}
                suggestionsTitle={
                  isExperimentsRoute ? 'Experiment analysis & actions' : undefined
                }
              />

              {activeClarification && (
                <div
                  className={
                    isPaperReader
                      ? 'px-3 pt-1.5 bg-background'
                      : 'px-3.5 pt-2 bg-background'
                  }
                >
                  <ClarificationCard
                    interruptId={activeClarification.interruptId}
                    questions={activeClarification.questions}
                    status={activeClarification.status}
                    onResume={handleResumeHitl}
                    compact
                  />
                </div>
              )}

              <Composer
                variant="companion"
                className={
                  isPaperReader
                    ? 'px-3 pb-2.5 pt-1.5 bg-background'
                    : 'px-3.5 pb-3 pt-2 bg-background'
                }
                placeholder={
                  isPaperReader
                    ? 'Ask about this paper…'
                    : isExperimentsRoute
                      ? 'Ask about experiments, sweeps, or runs…'
                      : 'Ask about your project or library…'
                }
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
                isReaderContext={isPaperReader}
                readerPaper={isPaperReader ? readerPaper : null}
                openReaderPapers={isPaperReader ? openReaderPapers : []}
                selectedReaderPaperIds={selectedReaderPaperIds}
                onSelectedReaderPaperIdsChange={setSelectedReaderPaperIds}
                activeTabDriftPaper={activeTabDriftPaper}
                onAddDriftPaperToChat={handleAddDriftPaperToChat}
                onNewChatForDriftPaper={handleNewChatForDriftPaper}
                quotedPassage={quotedPassage}
                onClearQuotedPassage={() => setQuotedPassage(null)}
                isStreaming={thread.isStreaming}
                onSend={(text) => handleSend(text)}
                onStop={() => void thread.stop()}
              />
            </>
          )}
        </div>
      </aside>

      <ContextPicker
        open={Boolean(pickerTab)}
        onOpenChange={(open) => !open && setPickerTab(null)}
        initialTab={pickerTab ?? 'library'}
        spaceId={activeSpaceId}
        selectedIds={selectedIdSet}
        onSelect={(entries) => turnCtx.addSources(entries)}
      />
    </>
  );
}

function isDedicatedAiOrEditorRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === '/ai' || pathname.startsWith('/ai/') || pathname === '/chat') {
    return true;
  }
  if (/^\/pages\/[^/]+(\/|$)/.test(pathname)) {
    return true;
  }
  if (/^\/projects\/[^/]+\/(?:pages\/[^/]+|drafts\/[^/]+|editor|preview)(\/|$)/.test(pathname)) {
    return true;
  }
  return false;
}

export function CompanionDrawer() {
  const isOpen = useAiCompanionStore((s) => s.isOpen);
  const pathname = usePathname();

  if (!isOpen || isDedicatedAiOrEditorRoute(pathname)) return null;
  return <CompanionDrawerInner />;
}

export default CompanionDrawer;
