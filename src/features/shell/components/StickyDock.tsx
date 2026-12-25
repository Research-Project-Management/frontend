'use client';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Search, X, Loader2, MessageSquare, StickyNote, Sparkles } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useChatBadgeCounts } from '@/features/chat/hooks/use-chat-queries';
import { useSticky } from '@/features/projects/stickies/hooks/use-sticky';
import { getStickyColorConfig, type Sticky } from '@/features/projects/stickies/types/sticky.types';
import Content, { type StickiesEditorHandle } from '@/features/projects/stickies/components/card/Content';
import Toolbar from '@/features/projects/stickies/components/card/Toolbar';
import { Skeleton } from '@/shared/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/shared/components/ui/dialog';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { stripHtml } from '@/features/projects/stickies/utils/sticky.utils';
import { useAiCompanionStore } from '@/features/ai';
import { useChatStore } from '@/features/chat/store/chat.store';
import { APP_EVENTS, onAppEvent } from '@/config/events';
const FloatingChatWidget = dynamic(
  () => import('@/features/chat/components/FloatingChatWidget'),
  { ssr: false }
);
import {
  EmptyStickiesIllustration,
  ModalStickyCard,
  QuickToolsHubIcon,
  StickyRailIcon,
} from './StickyDockParts';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
export { QuickToolsHubIcon, StickyRailIcon, OPEN_STICKIES_MODAL_EVENT, emitOpenStickiesModal } from './StickyDockParts';
export interface StickyDockProps {
  className?: string;
  buttonClassName?: string;
  mode?: 'sidebar' | 'floating' | 'inline-sidebar';
  onAiClick?: () => void;
  isAiActive?: boolean;
  aiTooltip?: string;
  hideAi?: boolean;
  hideChat?: boolean;
}
export default function StickyDock({
  className,
  buttonClassName,
  mode = 'sidebar',
  onAiClick,
  isAiActive,
  aiTooltip,
  hideAi = false,
  hideChat = false,
}: StickyDockProps = {}) {
  const [isPillOpen, setIsPillOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeStickyId, setActiveStickyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const isAiOpen = useAiCompanionStore((s) => s.isOpen);
  const aiWidth = useAiCompanionStore((s) => s.width);
  const toggleAiOpen = useAiCompanionStore((s) => s.toggleOpen);
  const showAi = !hideAi;
  const hasCustomAiHandler = Boolean(onAiClick);
  const drawerOpen = !showAi || hasCustomAiHandler ? false : isAiOpen;
  const aiButtonActive = !showAi ? false : hasCustomAiHandler ? Boolean(isAiActive) : isAiOpen;
  const pathname = usePathname();
  const { totalBadgeCount } = useChatBadgeCounts();
  const isChatActive = pathname === '/chat' || pathname.startsWith('/chat/');
  const isAiRoute = pathname === '/ai' || pathname.startsWith('/ai/');
  const isFloatingChatOpen = useChatStore((s) => s.isFloatingChatOpen);
  const toggleFloatingChat = useChatStore((s) => s.toggleFloatingChat);
  const isFloating = mode === 'floating';
  const isInlineSidebar = mode === 'inline-sidebar';
  const tooltipSide = isFloating ? 'left' : 'right';
  const [editor, setEditor] = useState<StickiesEditorHandle | null>(null);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isPillOpen) return;
    function handleClickOutside(event: MouseEvent | PointerEvent) {
      if (dockRef.current && !dockRef.current.contains(event.target as Node)) {
        setIsPillOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsPillOpen(false);
      }
    }
    document.addEventListener('pointerdown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPillOpen]);
  useEffect(() => {
    if (!isFloating) return;
    return onAppEvent(APP_EVENTS.OPEN_STICKIES_MODAL, () => setIsModalOpen(true));
  }, [isFloating]);
  const { query, mutations } = useSticky({
    enabled: isModalOpen || Boolean(activeStickyId),
  });
  const stickies = useMemo(() => (query.data || []) as Sticky[], [query.data]);
  const activeSticky = useMemo(
    () => stickies.find((s) => s.id === activeStickyId) || null,
    [stickies, activeStickyId]
  );
  const filteredStickies = useMemo(() => {
    if (!searchQuery.trim()) return stickies;
    const lower = searchQuery.toLowerCase();
    return stickies.filter(
      (s) =>
        s.title?.toLowerCase().includes(lower) ||
        stripHtml(s.content || '').toLowerCase().includes(lower)
    );
  }, [stickies, searchQuery]);
  const handleCreateSticky = async () => {
    let created: Sticky | undefined;
    try {
      created = await mutations.create.mutateAsync({});
    } catch (_err) {
      /* Toast error is handled automatically by useSticky onError */
      return;
    }
    if (created?.id) {
      setActiveStickyId(created.id);
    }
  };
  const colorConfig = getStickyColorConfig(activeSticky?.color || 'pink-1');
  const floatingRightPx = drawerOpen ? aiWidth + 24 : 20;
  const stickyNoteRightPx = drawerOpen ? aiWidth + 76 : 72;
  return (
    <>
      {isInlineSidebar ? (
        <div className={cn('flex flex-col items-center gap-1.5 w-full', className)}>
          {!hideChat && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  type="button"
                  aria-label="Chat"
                  onClick={() => {
                    setActiveStickyId(null);
                    setIsModalOpen(false);
                    toggleFloatingChat();
                  }}
                  className={cn(
                    'px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden flex size-9 items-center justify-center rounded-md duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    isFloatingChatOpen || isChatActive
                      ? 'bg-muted text-foreground font-medium'
                      : 'text-foreground hover:bg-muted font-normal',
                  )}
                >
                  <MessageSquare className="size-4.5 shrink-0 text-foreground" strokeWidth={1.8} />
                  {totalBadgeCount > 0 && (
                    <span className="absolute top-1 right-1 flex h-3.5 min-w-3.5 px-0.5 items-center justify-center rounded-full bg-primary text-primary-foreground font-mono text-9 font-semibold leading-none pointer-events-none">
                      {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
                    </span>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={6} className="text-xs">
                Chat
              </TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                type="button"
                aria-label="Your stickies"
                onClick={() => {
                  if (isFloatingChatOpen) toggleFloatingChat();
                  setIsModalOpen(true);
                }}
                className={cn(
                  'px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden flex size-9 items-center justify-center rounded-md duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  isModalOpen || Boolean(activeStickyId)
                    ? 'bg-muted text-foreground font-medium'
                    : 'text-foreground hover:bg-muted font-normal',
                )}
              >
                <StickyNote className="size-4.5 shrink-0 text-foreground" strokeWidth={1.8} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={6} className="text-xs">
              Your stickies
            </TooltipContent>
          </Tooltip>
        </div>
      ) : (
      <div
        ref={dockRef}
        style={isFloating ? { right: `${floatingRightPx}px` } : undefined}
        className={cn(
          isFloating
            ? cn(
                'hidden md:flex fixed bottom-5 z-40 items-center justify-center size-10 transition-colors duration-200',
                (drawerOpen || isChatActive || isAiRoute) &&
                  'opacity-0 pointer-events-none scale-90 translate-y-2'
              )
            : 'relative flex items-center justify-center size-8',
          className
        )}
      >
        {/* ── A. Trigger Button (Floating Bottom-Right or Sidebar Rail) ──── */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              onClick={() => setIsPillOpen(true)}
              aria-label={isFloating ? 'Quick Tools' : 'Stickies'}
              className={cn(
                'px-0 py-0 gap-0 text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0',
                isFloating
                  ? 'relative flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-overlay transition-colors duration-200 outline-none focus-visible:ring-1 focus-visible:ring-ring select-none cursor-pointer hover:bg-muted'
                  : 'relative flex size-8 shrink-0 items-center justify-center rounded-md text-foreground transition-colors duration-200 outline-none select-none cursor-pointer focus-visible:ring-2 focus-visible:ring-primary before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden',
                isPillOpen
                  ? 'opacity-0 pointer-events-none'
                  : isFloating
                  ? aiButtonActive || activeStickyId || isFloatingChatOpen
                    ? 'bg-muted'
                    : ''
                  : activeStickyId
                  ? 'bg-sidebar-accent'
                  : 'hover:bg-sidebar-hover',
                buttonClassName
              )}
            >
              {isFloating ? (
                <QuickToolsHubIcon className="size-4.5 shrink-0 text-foreground" />
              ) : (
                <StickyRailIcon className="size-4.5 shrink-0" />
              )}
              {isFloating && !isPillOpen && totalBadgeCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-primary text-primary-foreground font-mono text-9 font-semibold leading-none pointer-events-none">
                  {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
                </span>
              )}
            </Button>
          </TooltipTrigger>
          {!isPillOpen && (
            <TooltipContent side={tooltipSide} sideOffset={10}>
              {isFloating ? 'Quick Tools' : 'Stickies'}
            </TooltipContent>
          )}
        </Tooltip>
        {/* ── B. Speed-Dial Action Pill ──── */}
        <AnimatePresence>
          {isPillOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.88, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.88, y: 10 }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                'absolute bottom-0 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-1.5 py-1.5 px-[3px] rounded-full border border-border bg-background shadow-overlay select-none',
                isFloating ? 'w-[42px]' : 'bottom-11 md:bottom-0 w-[38px]'
              )}
            >
              {showAi && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon"
                      type="button"
                      onClick={() => {
                        if (onAiClick) {
                          onAiClick();
                        } else {
                          toggleAiOpen();
                        }
                        setIsPillOpen(false);
                      }}
                      aria-label="AI Assistant"
                      className={cn(
                        'p-0 gap-0 has-[>svg]:px-0 size-8 flex items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                        aiButtonActive && 'bg-muted'
                      )}
                    >
                      <Sparkles className="size-4 text-foreground shrink-0" strokeWidth={1.75} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side={tooltipSide} sideOffset={12}>
                    {aiTooltip ?? 'AI Assistant (Ctrl+J)'}
                  </TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon"
                    type="button"
                    onClick={() => {
                      if (pathname === '/chat' || pathname.startsWith('/chat/')) {
                        setIsPillOpen(false);
                      } else {
                        setActiveStickyId(null);
                        toggleFloatingChat();
                        setIsPillOpen(false);
                      }
                    }}
                    className={cn(
                      'p-0 gap-0 has-[>svg]:px-0 relative size-8 flex items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      (isFloatingChatOpen || isChatActive) && 'bg-muted'
                    )}
                    aria-label="Chat"
                  >
                    <MessageSquare className="size-4 text-foreground shrink-0" strokeWidth={1.75} />
                    {totalBadgeCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 px-0.5 items-center justify-center rounded-full bg-primary text-primary-foreground font-mono text-9 font-semibold leading-none pointer-events-none">
                        {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
                      </span>
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side={tooltipSide} sideOffset={12}>
                  Chat
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon"
                    type="button"
                    onClick={() => {
                      if (isFloatingChatOpen) toggleFloatingChat();
                      setIsModalOpen(true);
                      setIsPillOpen(false);
                    }}
                    className={cn(
                      'p-0 gap-0 has-[>svg]:px-0 size-8 flex items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      (isModalOpen || Boolean(activeStickyId)) && 'bg-muted'
                    )}
                    aria-label="Your stickies"
                  >
                    <StickyNote className="size-4 text-foreground shrink-0" strokeWidth={1.75} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side={tooltipSide} sideOffset={12}>
                  Your stickies
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon"
                    type="button"
                    onClick={() => setIsPillOpen(false)}
                    className="p-0 size-8 flex items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    aria-label="Close"
                  >
                    <X className="size-4" strokeWidth={2} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side={tooltipSide} sideOffset={12}>
                  Close
                </TooltipContent>
              </Tooltip>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      )}
      {/* ── C. 'Your stickies' Modal ───────── */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[860px] md:max-w-[940px] lg:max-w-[1000px] w-full h-[520px] max-h-[80dvh] p-4 sm:p-6 rounded-md border border-border/80 bg-background shadow-overlay font-sans gap-0 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-4 sm:pb-5 shrink-0 select-none min-w-0">
            <div className={cn('flex items-center gap-2 min-w-0', isSearchOpen && 'max-sm:hidden')}>
              <DialogTitle className="text-15 font-medium text-foreground tracking-tight truncate">
                Your stickies
              </DialogTitle>
              <DialogDescription className="sr-only">
                Manage and search your personal stickies
              </DialogDescription>
            </div>
            {isSearchOpen && (
              <div className="sr-only sm:hidden">
                <DialogTitle>Your stickies</DialogTitle>
                <DialogDescription>Manage and search your personal stickies</DialogDescription>
              </div>
            )}
            <div className={cn('flex items-center gap-1.5 sm:gap-3 min-w-0', isSearchOpen && 'max-sm:flex-1')}>
              {isSearchOpen ? (
                <div className="relative flex items-center flex-1 min-w-0 sm:flex-none animate-in fade-in duration-150">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <Input
                    type="text"
                    autoFocus
                    aria-label="Search stickies"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setIsSearchOpen(false);
                        setSearchQuery('');
                      }
                    }}
                    placeholder="Search stickies..."
                    className="h-8 w-full sm:w-48 rounded-md border border-border bg-background pl-8 pr-7 text-12 max-md:text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:border-border transition-colors"
                  />
                  <Button variant="ghost" size="icon"
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      if (searchQuery) {
                        setSearchQuery('');
                      } else {
                        setIsSearchOpen(false);
                      }
                    }}
                    className="p-0 absolute right-1.5 top-1/2 -translate-y-1/2 size-5 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer rounded transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
                    title={searchQuery ? 'Clear search' : 'Close search'}
                    aria-label={searchQuery ? 'Clear search' : 'Close search'}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              ) : (
                <Button variant="ghost" size="icon"
                  type="button"
                  onClick={() => setIsSearchOpen(true)}
                  className="p-0 size-7 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                  title="Search stickies"
                  aria-label="Search stickies"
                >
                  <Search className="size-4" />
                </Button>
              )}
              <Button variant="ghost" size="default"
                type="button"
                onClick={handleCreateSticky}
                disabled={mutations.create.isPending}
                aria-label="Add sticky"
                className="has-[>svg]:px-2 sm:has-[>svg]:px-2.5 h-8 px-2 sm:px-2.5 rounded-md text-13 font-medium text-primary hover:bg-primary/10 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 select-none shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {mutations.create.isPending ? (
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                ) : (
                  <Plus className="size-4 text-primary" strokeWidth={2} />
                )}
                <span className={cn(isSearchOpen ? 'max-sm:sr-only' : 'max-[380px]:sr-only')}>
                  Add sticky
                </span>
              </Button>
              <Button variant="ghost" size="icon"
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-0 size-7 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                title="Close"
                aria-label="Close stickies"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>
          {/* Modal Body */}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {query.isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 h-full content-start">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-[220px] rounded-md border border-border bg-card p-4 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <Skeleton className="h-4 w-3/4 rounded-sm" />
                      <Skeleton className="h-3 w-full rounded-sm opacity-60" />
                      <Skeleton className="h-3 w-5/6 rounded-sm opacity-60" />
                    </div>
                    <Skeleton className="h-3 w-1/3 rounded-sm opacity-40" />
                  </div>
                ))}
              </div>
            ) : filteredStickies.length === 0 ? (
              <div className="w-full h-full flex-1 rounded-md bg-muted/40 dark:bg-muted/20 border border-border/40 py-10 sm:py-16 px-4 sm:px-6 flex flex-col items-center justify-center text-center select-none">
                <EmptyStickiesIllustration className="size-24 sm:size-28 mb-4" />
                <p className="text-13 text-muted-foreground leading-relaxed max-w-sm">
                  {searchQuery
                    ? 'No stickies match your search query.'
                    : 'Jot down an idea, capture an aha, or record a brainwave. Add a sticky to get started.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 h-full overflow-y-auto pr-1 content-start">
                {filteredStickies.map((note) => (
                  <ModalStickyCard
                    key={note.id}
                    sticky={note}
                    onUpdate={(id, updates) => mutations.update.mutate({ stickyId: id, updates })}
                    onDelete={(id) => {
                      mutations.remove.mutate(id);
                      if (activeStickyId === id) setActiveStickyId(null);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {/* ── D. Floating Sticky Note ─────────────────────────────── */}
      {activeSticky && (
        <div
          className={cn(
            'fixed z-50 w-[min(288px,calc(100vw-5.5rem))] rounded-md shadow-raised-200 border border-border/40 overflow-hidden flex flex-col animate-in fade-in slide-in-from-bottom-2 duration-200',
            isFloating
              ? 'right-4 bottom-[calc(4rem+env(safe-area-inset-bottom))] md:right-(--sticky-right) md:bottom-5 transition-[right] duration-200'
              : 'left-4 bottom-14 md:left-[54px] md:bottom-12'
          )}
          style={{
            backgroundColor: colorConfig.bg,
            color: colorConfig.text,
            ...(isFloating
              ? ({ '--sticky-right': `${stickyNoteRightPx}px` } as React.CSSProperties)
              : {}),
          }}
        >
          <div className="flex items-center justify-between px-3 pt-2 pb-0.5 select-none">
            <span className="text-10 opacity-40 font-mono">
              {activeSticky.updatedAt ? new Date(activeSticky.updatedAt).toLocaleDateString() : ''}
            </span>
            <Button variant="ghost" size="icon"
              type="button"
              onClick={() => setActiveStickyId(null)}
              className="p-0 size-5 rounded flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition-colors opacity-70 hover:opacity-100 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
              title="Close sticky"
              aria-label="Close sticky"
            >
              <X className="size-3.5" />
            </Button>
          </div>
          <Content
            sticky={activeSticky}
            onUpdate={(id, updates) => mutations.update.mutate({ stickyId: id, updates })}
            onReady={setEditor}
          />
          <div className="shrink-0">
            <Toolbar
              sticky={activeSticky}
              onUpdate={(id, updates) => mutations.update.mutate({ stickyId: id, updates })}
              onDelete={(id) => {
                mutations.remove.mutate(id);
                setActiveStickyId(null);
              }}
              editor={editor}
              activeModal={activeModal}
              onActiveModalChange={setActiveModal}
            />
          </div>
        </div>
      )}
      {!hideChat && (isFloating || isInlineSidebar) && (
        <FloatingChatWidget side={isInlineSidebar ? 'left' : 'right'} />
      )}
    </>
  );
}
