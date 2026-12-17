'use client';

import { Button } from '@/shared/components/ui/button';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowDown,
  BookOpen,
  Loader2,
} from 'lucide-react';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { loadCollectionSources } from '../../context/library';
import type { ContextTab, SourceEntry } from '../../context/source.port';
import { useActiveAiSpace } from '../../context/space';
import { buildTurnPayload } from '../../context/turn-payload';
import { useTurnContext } from '../../context/use-context';
import { aiNotify } from '../../engine/notify';
import {
  toCompanionSpaceKey,
  useAiCompanionStore,
  useAiUIStore,
} from '../../engine/shell';
import {
  collectRevertSpanFromIndex,
  useUndoToMessage,
} from '../../engine/turn-rewind';
import { useAiThread } from '../../engine/use-thread';
import type { HitlDecision } from '../../types/message';
import { Composer } from '../composer/Composer';
import { ContextPicker } from '../context/ContextPicker';
import {
  ClarificationCard,
  findActiveClarification,
} from '../parts/ClarificationCard';
import {
  HitlApprovalPart,
  findActiveHitlApproval,
} from '../parts/HitlApprovalPart';
import { MessageParts } from '../parts/MessageParts';
import { StreamErrorCard } from '../parts/StreamErrorCard';
import { ChatLandingView } from './ChatLandingView';
import { KnowledgeDrawer } from './KnowledgeDrawer';
import { EmptyConversation } from './chat-page.constants';

export function ChatPage() {
  const { chatId: routeChatId } = useParams<{ chatId?: string }>();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialQ = searchParams.get('q') || undefined;
  const initialProject = searchParams.get('project') || undefined;
  const collectionId = searchParams.get('collectionId') || undefined;

  const [assignedChatId, setAssignedChatId] = useState<string | null>(null);
  const [clearedRouteChat, setClearedRouteChat] = useState(false);
  const effectiveChatId = clearedRouteChat
    ? assignedChatId
    : (routeChatId ?? assignedChatId);

  useEffect(() => {
    setClearedRouteChat(false);
  }, [routeChatId]);

  useEffect(() => {
    if (pathname === '/ai') {
      setAssignedChatId(null);
    }
  }, [pathname]);

  const isSidebarOpen = useAiUIStore((s) => s.isSidebarOpen);
  const pendingWorkspacePrompt = useAiCompanionStore(
    (s) => s.pendingWorkspacePrompt,
  );
  const setPendingWorkspacePrompt = useAiCompanionStore(
    (s) => s.setPendingWorkspacePrompt,
  );
  const { spaceId: workspaceSpaceId } = useActiveAiSpace(initialProject);
  const workspaceSpaceKey = toCompanionSpaceKey(workspaceSpaceId);
  const prevWorkspaceSpaceKeyRef = useRef<string>(workspaceSpaceKey);
  const [pickerTab, setPickerTab] = useState<ContextTab | null>(null);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [promptToFill, setPromptToFill] = useState(initialQ ?? '');
  const [draftRevision, setDraftRevision] = useState(0);

  const handleRestorePrompt = useCallback((prompt: string) => {
    setPromptToFill(prompt);
    setDraftRevision((rev) => rev + 1);
  }, []);

  const thread = useAiThread({
    threadKey: effectiveChatId || `draft:workspace:${workspaceSpaceKey}`,
    chatId: effectiveChatId,
    spaceId: workspaceSpaceId,
    mode: 'chat',
    onChatIdAssigned: (newId) => {
      setAssignedChatId(newId);
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `/ai/${newId}`);
      }
    },
  });

  const effectiveSpaceId = thread.spaceId ?? workspaceSpaceId;

  const handleSessionReset = useCallback(() => {
    setAssignedChatId(null);
    setClearedRouteChat(true);
    if (typeof window !== 'undefined' && pathname !== '/ai') {
      window.history.replaceState(null, '', '/ai');
    }
  }, [pathname]);

  useEffect(() => {
    if (prevWorkspaceSpaceKeyRef.current !== workspaceSpaceKey) {
      prevWorkspaceSpaceKeyRef.current = workspaceSpaceKey;
      handleSessionReset();
    }
  }, [workspaceSpaceKey, handleSessionReset]);

  useEffect(() => {
    if (!effectiveChatId || thread.isLoadingHistory || thread.messages.length === 0) {
      return;
    }
    const targetSpaceId = thread.spaceId ?? null;
    if (targetSpaceId === workspaceSpaceId) return;

    prevWorkspaceSpaceKeyRef.current = toCompanionSpaceKey(targetSpaceId);
    const spaceStore = useSpaceStore.getState();
    if (targetSpaceId) {
      spaceStore.setProjectSpace({ id: targetSpaceId });
    } else {
      spaceStore.setPersonalSpace();
    }
  }, [
    effectiveChatId,
    thread.isLoadingHistory,
    thread.messages.length,
    thread.spaceId,
    workspaceSpaceId,
  ]);

  const turnCtx = useTurnContext({ spaceId: effectiveSpaceId });

  const handleUndoMessage = useUndoToMessage({
    messages: thread.messages,
    chatId: effectiveChatId,
    spaceId: effectiveSpaceId,
    trimMessages: thread.trimMessages,
    resetThread: thread.reset,
    onSessionReset: handleSessionReset,
    onRestorePrompt: handleRestorePrompt,
    onRestoreAttachments: turnCtx.restoreAttachments,
  });

  // Preload collection papers when ?collectionId= is passed
  const preloadedCollectionRef = useRef<string | null>(null);
  useEffect(() => {
    if (!collectionId || preloadedCollectionRef.current === collectionId) {
      return;
    }
    preloadedCollectionRef.current = collectionId;
    loadCollectionSources(collectionId, effectiveSpaceId)
      .then((entries) => {
        if (entries.length > 0) {
          turnCtx.addSources(entries);
        }
      })
      .catch((err) => {
        aiNotify.error('Could not load collection', err, 'ai-collection-preload');
      });
  }, [collectionId, effectiveSpaceId, turnCtx]);

  const { resume: resumeThread, retry: retryThread } = thread;

  const handleResumeHitl = useCallback(
    (decisions: HitlDecision[]) => {
      void resumeThread(decisions, effectiveSpaceId);
    },
    [resumeThread, effectiveSpaceId],
  );

  const handleRetry = useCallback(() => {
    void retryThread();
  }, [retryThread]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (thread.isStreaming) return;
      const trimmed = text.trim();
      if (!trimmed && turnCtx.attachments.length === 0) return;

      let effectiveSources: readonly SourceEntry[] = turnCtx.sources;
      if (effectiveSources.length === 0) {
        for (let i = thread.messages.length - 1; i >= 0; i--) {
          const msg = thread.messages[i];
          if (
            msg.role === 'user' &&
            msg.attachments &&
            msg.attachments.length > 0
          ) {
            effectiveSources = msg.attachments.map((a) => ({
              id: a.id,
              name: a.name,
              size: a.size,
              enabled: true,
              sourceType:
                a.sourceType === 'library' || a.sourceType === 'paper'
                  ? a.sourceType
                  : 'upload',
            }));
            break;
          }
        }
      }

      const sendOptions = buildTurnPayload({
        mode: 'chat',
        spaceId: effectiveSpaceId,
        chatId: effectiveChatId,
        sources: effectiveSources,
        attachmentSources: turnCtx.sources,
        webSearchEnabled: turnCtx.webSearchEnabled,
        webSearchSites: turnCtx.webSearchSites,
      });

      turnCtx.clearSources();
      await thread.send(trimmed, sendOptions);
    },
    [thread, turnCtx, effectiveSpaceId, effectiveChatId],
  );

  // Consume handoff prompt from Home AI Assistant (full-screen navigation)
  useEffect(() => {
    if (!pendingWorkspacePrompt?.text || thread.isStreaming) return;
    const prompt = { ...pendingWorkspacePrompt };
    setPendingWorkspacePrompt(null);

    const attachedSources: SourceEntry[] = (prompt.attachedFiles ?? []).map(
      (f) => ({
        id: f.id,
        name: f.name,
        size: f.size,
        enabled: true,
        sourceType: f.sourceType || 'upload',
        ...(f.itemId ? { itemId: f.itemId } : {}),
        ...(f.fileId ? { fileId: f.fileId } : {}),
        ...(f.hasPdf !== undefined ? { hasPdf: f.hasPdf } : {}),
      }),
    );

    const targetSpaceId =
      prompt.spaceId !== undefined
        ? prompt.spaceId
        : workspaceSpaceId;

    const sendOptions = buildTurnPayload({
      mode: 'chat',
      spaceId: targetSpaceId,
      chatId: null,
      sources: attachedSources,
      attachmentSources: attachedSources,
      extraDocumentIds: prompt.documentIds,
      webSearchEnabled: Boolean(prompt.webSearch),
      webSearchSites: prompt.webSearchSites ?? [],
      webSearchSitesOverride:
        prompt.webSearchSites || (prompt.webSearch ? ['*'] : undefined),
    });

    void thread.send(prompt.text.trim(), sendOptions);
  }, [
    pendingWorkspacePrompt,
    setPendingWorkspacePrompt,
    thread,
    workspaceSpaceId,
  ]);

  // Auto-send ?q= on initial entry (use ref so timer isn't dropped on callback churn)
  const autoSentQRef = useRef<string | null>(null);
  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;
  useEffect(() => {
    if (initialQ && !effectiveChatId && autoSentQRef.current !== initialQ) {
      autoSentQRef.current = initialQ;
      const timer = setTimeout(() => {
        void sendMessageRef.current(initialQ);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [initialQ, effectiveChatId]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const isUp = el.scrollHeight - el.scrollTop - el.clientHeight > 200;
    setShowScrollButton((prev) => (prev !== isUp ? isUp : prev));
  }, []);

  const handleScrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || thread.messages.length === 0) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 180;
    if (nearBottom || !thread.isStreaming) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [thread.messages, thread.isStreaming]);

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

  const lastMessage = thread.messages[thread.messages.length - 1];
  const isWaitingFirstChunk =
    thread.isStreaming && (!lastMessage || lastMessage.role === 'user');

  const showWelcome =
    !effectiveChatId &&
    !thread.isStreaming &&
    !thread.isLoadingHistory &&
    thread.messages.length === 0;

  return (
    <div className="h-full relative">
      <div className="absolute top-2.5 right-3.5 z-20 flex items-center">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setKnowledgeOpen(true)}
          aria-label="Open space knowledge"
          className="h-8 gap-1.5 px-2.5 text-12 font-medium bg-background/85 backdrop-blur-sm border-border/80 shadow-none text-foreground hover:bg-muted cursor-pointer"
        >
          <BookOpen className="size-3.5 text-ai shrink-0" aria-hidden="true" />
          <span>Knowledge</span>
        </Button>
      </div>

      {showWelcome ? (
        <ChatLandingView
          isSidebarOpen={isSidebarOpen}
          workspaceSpaceId={workspaceSpaceId}
          effectiveSpaceId={effectiveSpaceId}
          promptToFill={promptToFill}
          draftRevision={draftRevision}
          sources={turnCtx.sources}
          uploadingFiles={turnCtx.uploadingFiles}
          isUploading={turnCtx.isUploading}
          onUploadFiles={turnCtx.uploadFiles}
          onRemoveSource={turnCtx.removeSource}
          onToggleSource={turnCtx.toggleSource}
          pickerTab={pickerTab}
          onOpenPicker={setPickerTab}
          selectedIds={selectedIdSet}
          onSelectSources={(entries) => turnCtx.addSources(entries)}
          webSearchEnabled={turnCtx.webSearchEnabled}
          webSearchSites={turnCtx.webSearchSites}
          onWebSearchChange={turnCtx.setWebSearchEnabled}
          onWebSearchSitesChange={turnCtx.setWebSearchSites}
          isStreaming={thread.isStreaming}
          onSend={sendMessage}
          onStop={() => void thread.stop()}
        />
      ) : (
        <div className="h-full flex flex-col relative">
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto"
          >
            {thread.isLoadingHistory ? (
              <div className="flex items-center justify-center h-full">
                <div className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="size-2 rounded-full bg-muted-foreground/40 animate-typing-dot motion-reduce:animate-none"
                      style={{ animationDelay: `${i * 0.2}s` }}
                    />
                  ))}
                </div>
              </div>
            ) : thread.messages.length === 0 && !thread.isStreaming ? (
              <EmptyConversation />
            ) : (
              <div
                className="max-w-3xl mx-auto px-4 sm:px-6 pt-12 pb-6 space-y-6"
              >
                {thread.messages.map((msg, i) => {
                  const isLast = i === thread.messages.length - 1;
                  const affectedMutationCount =
                    msg.role === 'user'
                      ? collectRevertSpanFromIndex(thread.messages, i).mutationCount
                      : 0;
                  return (
                    <MessageParts
                      key={msg.id || i}
                      message={msg}
                      isStreaming={isLast && thread.isStreaming && msg.role === 'assistant'}
                      affectedMutationCount={affectedMutationCount}
                      onUndoMessage={
                        msg.role === 'user'
                          ? (revertWorkspaceChanges) =>
                              handleUndoMessage(i, revertWorkspaceChanges)
                          : undefined
                      }
                      onResumeHitl={handleResumeHitl}
                      dockActiveClarification={Boolean(activeClarification || activeHitlApproval)}
                    />
                  );
                })}

                {isWaitingFirstChunk && (
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-panel/70 border border-border">
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-muted-foreground shrink-0" />
                      <span className="text-xs text-muted-foreground">
                        Thinking…
                      </span>
                    </div>
                  </div>
                )}

                {thread.error && (
                  <StreamErrorCard
                    error={thread.error}
                    disabled={thread.isStreaming}
                    onRetry={handleRetry}
                  />
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input Bar */}
          <div className="shrink-0 bg-background/80 backdrop-blur-sm p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] relative">
            {showScrollButton && (
              <Button variant="outline" size="icon-lg"
                type="button"
                onClick={handleScrollToBottom}
                className="absolute -top-12 left-1/2 -translate-x-1/2 z-30 flex size-9 items-center justify-center rounded-full border border-border bg-background text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
                title="Scroll to bottom"
                aria-label="Scroll to bottom"
              >
                <ArrowDown className="size-4 shrink-0" />
              </Button>
            )}

            {activeClarification && (
              <div className="max-w-3xl mx-auto mb-2.5">
                <ClarificationCard
                  interruptId={activeClarification.interruptId}
                  questions={activeClarification.questions}
                  status={activeClarification.status}
                  onResume={handleResumeHitl}
                />
              </div>
            )}

            {!activeClarification && activeHitlApproval && (
              <div className="max-w-3xl mx-auto mb-2.5">
                <HitlApprovalPart
                  part={activeHitlApproval}
                  onResume={handleResumeHitl}
                />
              </div>
            )}

            <Composer
              variant="workspace"
              placeholder="Ask about your project, library papers, or drafts…"
              initialValue={promptToFill}
              draftRevision={draftRevision}
              {...turnCtx.composerContextProps}
              onOpenPicker={setPickerTab}
              isStreaming={thread.isStreaming}
              onSend={sendMessage}
              onStop={() => void thread.stop()}
            />
          </div>

          <ContextPicker
            open={Boolean(pickerTab)}
            onOpenChange={(open) => !open && setPickerTab(null)}
            initialTab={pickerTab ?? 'library'}
            spaceId={effectiveSpaceId}
            selectedIds={selectedIdSet}
            onSelect={(entries) => turnCtx.addSources(entries)}
          />
        </div>
      )}

      <KnowledgeDrawer
        open={knowledgeOpen}
        onOpenChange={setKnowledgeOpen}
        spaceId={effectiveSpaceId}
      />
    </div>
  );
}

export default ChatPage;
