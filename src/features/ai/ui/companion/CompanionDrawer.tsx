'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ChevronRight,
  History,
  Maximize2,
  SquarePen,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useReaderStore } from '@/features/library/core/store/reader.store';
import { useActiveAiSpace } from '../../context/space';
import type {
  ContextTab,
  SourceEntry,
  SourceType,
} from '../../context/source.port';
import { buildTurnPayload } from '../../context/turn-payload';
import { useTurnContext } from '../../context/use-context';
import { threadPool } from '../../engine/pool';
import { useAiCompanionStore } from '../../engine/shell';
import { useAiThread } from '../../engine/use-thread';
import type { HitlDecision } from '../../types/message';
import { Composer, MAX_READER_SCOPE_DOCS } from '../composer/Composer';
import { ContextPicker } from '../context/ContextPicker';
import { CompanionHistory } from './CompanionHistory';
import { CompanionMessages } from './CompanionMessages';

const MIN_DRAWER_WIDTH = 280;
const MAX_DRAWER_WIDTH = 840;
const DEFAULT_DRAWER_WIDTH = 380;

function getResponsiveMaxWidth(): number {
  if (typeof window === 'undefined') return MAX_DRAWER_WIDTH;
  return Math.max(420, Math.min(MAX_DRAWER_WIDTH, Math.floor(window.innerWidth * 0.55)));
}

function CompanionDrawerInner() {
  const pathname = usePathname();
  const isPaperReader = Boolean(pathname?.includes('/library/papers/'));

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

  const {
    setOpen,
    width,
    setWidth,
    isHistoryView,
    toggleHistoryView,
    setHistoryView,
    activeChatId,
    setActiveChatId,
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
      activeChatId: s.activeChatId,
      setActiveChatId: s.setActiveChatId,
      pendingPrompt: s.pendingPrompt,
      setPendingPrompt: s.setPendingPrompt,
      quotedPassage: s.quotedPassage,
      setQuotedPassage: s.setQuotedPassage,
    })),
  );

  const { spaceId: activeSpaceId } = useActiveAiSpace();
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

  const threadKey = activeChatId || 'draft:companion';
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
      },
    ) => {
      if (thread.isStreaming) return;

      const effectiveSpaceId =
        overrides?.spaceId !== undefined ? overrides.spaceId : activeSpaceId;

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

      const explicitTurnSources = [...extraSources];

      if (isPaperReader) {
        const orderedTabs = selectedReaderPaperIds.map((id) => ({
          id,
          title:
            openReaderPapers.find((p) => p.id === id)?.title ||
            (readerPaper?.id === id ? readerPaper.title : undefined) ||
            'Paper',
        }));
        for (const tab of [...orderedTabs].reverse()) {
          if (!extraSources.some((f) => f.id === tab.id)) {
            extraSources.unshift({
              id: tab.id,
              name: tab.title,
              enabled: true,
              sourceType: 'paper',
            });
          }
        }
      } else if (
        quotedPassage?.paperId &&
        !extraSources.some((f) => f.id === quotedPassage.paperId)
      ) {
        extraSources.unshift({
          id: quotedPassage.paperId,
          name: quotedPassage.paperTitle || 'Quoted Paper',
          enabled: true,
          sourceType: 'paper',
        });
      }

      const cappedSources = isPaperReader
        ? extraSources.slice(0, MAX_READER_SCOPE_DOCS)
        : extraSources;

      let finalMessageText = rawText.trim();
      if (quotedPassage?.text && !overrides) {
        const pageBadge = quotedPassage.pageNumber
          ? ` (p. ${quotedPassage.pageNumber})`
          : '';
        const quoteBlock = `> "${quotedPassage.text.trim()}"${pageBadge}`;
        finalMessageText = finalMessageText
          ? `${quoteBlock}\n\n${finalMessageText}`
          : `${quoteBlock}\n\nExplain this passage, its methodology or context, and why it is important in the paper.`;
      }

      if (!finalMessageText && cappedSources.length === 0) return;

      const usePaperEndpoint =
        isPaperReader &&
        cappedSources.length === 1 &&
        cappedSources[0].id === readerPaper?.id;

      if (!overrides) {
        setQuotedPassage(null);
        setPromptToFill('');
      }

      const sendOptions = buildTurnPayload({
        mode: usePaperEndpoint ? 'paper' : 'chat',
        spaceId: effectiveSpaceId,
        chatId: activeChatId,
        sources: cappedSources,
        attachmentSources: explicitTurnSources,
        extraDocumentIds: overrides?.documentIds,
        webSearchEnabled: turnCtx.webSearchEnabled,
        webSearchSites: turnCtx.webSearchSites,
        webSearchSitesOverride: overrides?.webSearchSites,
        paper:
          usePaperEndpoint && readerPaper
            ? {
                paperId: readerPaper.id,
                paperTitle: readerPaper.title,
                quotedPassage: quotedPassage?.text,
                pageNumber: quotedPassage?.pageNumber,
              }
            : quotedPassage?.paperId
              ? {
                  paperId: quotedPassage.paperId,
                  paperTitle: quotedPassage.paperTitle,
                  quotedPassage: quotedPassage.text,
                  pageNumber: quotedPassage.pageNumber,
                }
              : undefined,
      });

      if (!overrides && !isPaperReader) {
        clearTurnSources();
      }
      await thread.send(finalMessageText, sendOptions);
    },
    [
      thread,
      activeSpaceId,
      turnCtx,
      clearTurnSources,
      isPaperReader,
      selectedReaderPaperIds,
      readerPaper,
      openReaderPapers,
      quotedPassage,
      setQuotedPassage,
      activeChatId,
    ],
  );

  // Consume external handoff prompts (Home ChatAi, Library Reader Ask AI)
  useEffect(() => {
    if (pendingPrompt && pendingPrompt.text && !thread.isStreaming) {
      const prompt = { ...pendingPrompt };
      setPendingPrompt(null);
      void handleSend(prompt.text, {
        spaceId: prompt.spaceId ?? prompt.projectId,
        documentIds: prompt.documentIds,
        attachedFiles: prompt.attachedFiles,
        webSearchSites:
          prompt.webSearchSites || (prompt.webSearch ? ['*'] : undefined),
      });
    }
  }, [pendingPrompt, thread.isStreaming, setPendingPrompt, handleSend]);

  const { resume: resumeThread, retry: retryThread } = thread;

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
    threadPool.get('draft:companion')?.reset();
    setActiveChatId(null);
    setHistoryView(false);
    setPromptToFill('');
    clearTurnSources();
    setSelectedReaderPaperIds(
      isPaperReader && readerPaper?.id ? [readerPaper.id] : [],
    );
  }, [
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

  // ── Resize Drag State ──────────────────────────────────────────────────────
  const [isResizing, setIsResizing] = useState(false);
  const [liveWidth, setLiveWidth] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [maxWidth, setMaxWidth] = useState(MAX_DRAWER_WIDTH);
  const startXRef = useRef(0);
  const startWidthRef = useRef(width);
  const latestClientXRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    const syncViewport = () => {
      setIsMobile(window.innerWidth < 768);
      setMaxWidth(getResponsiveMaxWidth());
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsResizing(true);
      startXRef.current = e.clientX;
      startWidthRef.current = width;
      latestClientXRef.current = e.clientX;
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
    },
    [width],
  );

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      latestClientXRef.current = e.clientX;
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          const delta = startXRef.current - latestClientXRef.current;
          const rawWidth = startWidthRef.current + delta;
          setLiveWidth(Math.min(Math.max(rawWidth, 240), getResponsiveMaxWidth()));
        });
      }
    };

    const handleMouseUp = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      setIsResizing(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';

      const delta = startXRef.current - latestClientXRef.current;
      const rawWidth = startWidthRef.current + delta;
      if (rawWidth < 200) {
        setOpen(false);
        setLiveWidth(null);
        setWidth(DEFAULT_DRAWER_WIDTH);
      } else {
        setWidth(Math.min(Math.max(rawWidth, MIN_DRAWER_WIDTH), getResponsiveMaxWidth()));
        setLiveWidth(null);
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { capture: true });
    window.addEventListener('mouseup', handleMouseUp, { capture: true });

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      window.removeEventListener('mousemove', handleMouseMove, { capture: true });
      window.removeEventListener('mouseup', handleMouseUp, { capture: true });
    };
  }, [isResizing, setOpen, setWidth]);

  const currentWidth = Math.min(liveWidth ?? width, maxWidth);

  const selectedIdSet = useMemo(
    () =>
      new Set([
        ...(isPaperReader ? selectedReaderPaperIds : []),
        ...turnCtx.sources.map((s) => s.id),
      ]),
    [isPaperReader, selectedReaderPaperIds, turnCtx.sources],
  );

  return (
    <>
      <div
        onClick={() => setOpen(false)}
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs md:hidden animate-in fade-in duration-150 motion-reduce:animate-none"
        aria-hidden="true"
      />

      {isResizing && (
        <div
          className="fixed inset-0 z-50 cursor-col-resize select-none pointer-events-auto"
          style={{ userSelect: 'none', cursor: 'col-resize' }}
        />
      )}

      <aside
        style={isMobile ? undefined : { width: `${currentWidth}px` }}
        aria-label="AI Assistant Companion Sidebar"
        className={cn(
          'flex flex-col bg-background relative pb-[env(safe-area-inset-bottom)]',
          'fixed inset-y-0 right-0 z-50 w-full sm:max-w-md shadow-lg border-l border-border animate-in slide-in-from-right duration-200 motion-reduce:animate-none motion-reduce:transform-none overflow-hidden',
          isPaperReader
            ? 'md:relative md:inset-auto md:z-auto md:order-3 md:h-full md:max-w-none md:shrink-0 md:rounded-none md:border-y-0 md:border-r-0 md:border-l md:border-border md:shadow-none md:animate-none md:overflow-visible'
            : 'md:relative md:inset-auto md:z-auto md:order-3 md:h-auto md:self-stretch md:max-w-none md:shrink-0 md:rounded-md md:border md:border-border md:mr-2 md:mb-2 md:shadow-none md:animate-none md:overflow-visible',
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
          onMouseDown={handleMouseDown}
          onDoubleClick={() => {
            setWidth(DEFAULT_DRAWER_WIDTH);
            setLiveWidth(null);
          }}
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
              setWidth(DEFAULT_DRAWER_WIDTH);
            }
          }}
          className={cn(
            'hidden md:flex absolute -left-1.5 top-0 bottom-0 w-3 cursor-col-resize items-center justify-center z-30 select-none group focus-visible:outline-none',
            isResizing && 'pointer-events-auto',
          )}
        >
          <div
            className={cn(
              'w-0.5 h-full transition-colors duration-150 bg-transparent group-hover:bg-ai/60',
              isResizing && 'bg-ai',
            )}
          />
        </div>

        <div className="flex flex-col h-full w-full min-h-0 overflow-hidden rounded-[inherit]">
          {isHistoryView ? (
            <header
              className={cn(
                'flex items-center justify-between px-2.5 sm:px-3 border-b border-border bg-transparent shrink-0 select-none',
                isPaperReader ? 'h-10 text-12' : 'h-11 text-13',
              )}
            >
              <span
                className={cn(
                  'font-semibold text-foreground tracking-tight',
                  isPaperReader ? 'text-12' : 'text-13',
                )}
              >
                Chat history
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setHistoryView(false)}
                    className="relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
                    aria-label="Back to chat"
                  >
                    <ChevronRight className="size-4 shrink-0 text-foreground" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={4}>
                  Back to chat
                </TooltipContent>
              </Tooltip>
            </header>
          ) : (
            <header
              className={cn(
                'flex items-center justify-between px-2.5 sm:px-3 border-b border-border bg-transparent shrink-0 select-none',
                isPaperReader ? 'h-10 text-12' : 'h-11 text-13',
              )}
            >
              <div className="flex items-center min-w-0 flex-1 mr-2">
                <span
                  className={cn(
                    'font-semibold text-foreground tracking-tight truncate',
                    isPaperReader ? 'text-12' : 'text-13',
                  )}
                  title="AI Assistant"
                >
                  AI Assistant
                </span>
              </div>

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

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      href={activeChatId ? `/ai/${activeChatId}` : '/ai'}
                      onClick={() => setOpen(false)}
                      className="relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
                      aria-label="Full screen"
                    >
                      <Maximize2 className="size-3.5 shrink-0 text-foreground" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={4}>
                    Full screen
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
                      aria-label="Collapse (Ctrl+J)"
                    >
                      <X className="size-3.5 shrink-0 text-foreground" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={4}>
                    Collapse (Ctrl+J)
                  </TooltipContent>
                </Tooltip>
              </div>
            </header>
          )}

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
                onRetry={handleRetry}
                isReaderContext={isPaperReader}
              />

              <Composer
                variant="companion"
                className={
                  isPaperReader
                    ? 'px-3 pb-2.5 pt-1.5 bg-background'
                    : 'px-3.5 pb-3 pt-2 bg-background'
                }
                placeholder={
                  isPaperReader
                    ? 'Ask about this paper, methods, or findings…'
                    : 'Ask about your project, library papers, or drafts…'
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
