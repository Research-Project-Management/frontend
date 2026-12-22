'use client';

/**
 * CollaboratorAvatarStack.tsx
 *
 * Real-Time Collaborator Presence Avatar Stack for Topbar (Block 7: UI Shell Layer).
 * Location: `features/editor/core/shell/topbar/CollaboratorAvatarStack.tsx`
 *
 * Collaborator avatar stack behavior:
 * - Overlapping circular avatars with distinct collaborator colors matching cursors.
 * - Profile image or user initials with live connection pulse indicator.
 * - Rich hover tooltip displaying user details, status, active file, and cursor line/column.
 * - 1-Click jump to collaborator's active cursor/file position.
 * - Interactive `+N` overflow popover when multiple collaborators are online.
 */

import React, { useMemo } from 'react';
import { useParams } from 'next/navigation';
import { CloudOff, FileCode, Loader2 } from 'lucide-react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';

import {
  useCollaborationPresence,
  type CollaboratorPresenceInfo,
} from '@/features/editor/core/hooks/useCollaboration';
import { getCollaboratorColor } from '@/features/editor/core/collaboration/CollaboratorCursors';
import {
  aggregateCollaboratorPresences,
  type AggregatedCollaboratorUser,
} from '@/features/editor/domain/collaboration/presence-aggregation';
import { getCachedUser } from '@/features/auth/services/auth.service';
import {
  editorCommandBus,
  useDocumentCollaborationStore,
} from '@/features/editor/core';
import { usePageStore } from '@/features/editor/core/store/editor.store';
import { Button } from '@/shared/components/ui/button';
import { useOnlineStatus } from '@/shared/lib/network';

export function getInitials(name?: string): string {
  if (!name || !name.trim()) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export interface CollaboratorAvatarStackProps {
  collaborators?: CollaboratorPresenceInfo[];
  maxVisible?: number;
  className?: string;
  onJumpToCollaborator?: (collaborator: CollaboratorPresenceInfo) => void;
}

export function CollaboratorAvatarStack({
  collaborators: propCollaborators,
  maxVisible = 3,
  className,
  onJumpToCollaborator,
}: CollaboratorAvatarStackProps) {
  const params = useParams<{ projectId?: string; pageId?: string }>();
  const storeActivePageId = usePageStore((s) => s.activeDocId);
  const currentPageId = usePageStore((s) => s.currentPage?.id ?? null);

  const pageId = storeActivePageId || currentPageId || params?.pageId || null;
  const projectId = params?.projectId || null;

  const { data: presenceData } = useCollaborationPresence(pageId, projectId);
  const realtimeStatus = useDocumentCollaborationStore((s) => s.realtimeStatus);
  const realtimeSessionEstablished = useDocumentCollaborationStore(
    (s) => s.realtimeSessionEstablished,
  );
  const isOnline = useOnlineStatus();
  const currentUserId = getCachedUser()?.id ?? null;

  const collaborators = useMemo(() => {
    const raw = propCollaborators ?? presenceData ?? [];
    return aggregateCollaboratorPresences(raw, currentUserId);
  }, [propCollaborators, presenceData, currentUserId]);

  const showConnectionBadge =
    isOnline &&
    realtimeSessionEstablished &&
    (realtimeStatus === 'connecting' || realtimeStatus === 'disconnected');

  if ((!collaborators || collaborators.length === 0) && !showConnectionBadge) {
    return null;
  }

  const visibleCollaborators = collaborators.slice(0, maxVisible);
  const overflowCollaborators = collaborators.slice(maxVisible);
  const remainingCount = overflowCollaborators.length;

  const canJumpCollaborator = (c: AggregatedCollaboratorUser): boolean =>
    !c.isSelf && Boolean(onJumpToCollaborator || c.cursor || c.activeFileId);

  const handleJump = (c: AggregatedCollaboratorUser) => {
    if (!canJumpCollaborator(c)) return;

    if (onJumpToCollaborator) {
      const original = propCollaborators?.find((p) => p.id === c.id || (p.userId && p.userId === c.id));
      onJumpToCollaborator(original || c);
      return;
    }

    const line = c.cursor?.line ?? 1;
    const column = c.cursor?.column ?? 1;
    const fileId = c.activeFileId;
    const filePath = c.activeFile;

    editorCommandBus.dispatch({
      type: 'navigation:jump-to-line',
      fileId,
      filePath,
      line,
      column,
      highlight: 'synctex',
    });
  };

  return (
    <div className={cn('flex items-center gap-1.5 select-none', className)}>
      {showConnectionBadge && (
        <Tooltip>
          <TooltipTrigger asChild>
            <div
              role="status"
              aria-live="polite"
              aria-label={
                realtimeStatus === 'disconnected'
                  ? 'Realtime sync paused. Local edits are preserved.'
                  : 'Connecting to realtime sync. Local edits are preserved.'
              }
              tabIndex={0}
              data-testid="realtime-connection-badge"
              className={cn(
                'inline-flex items-center gap-1 h-6 px-2 rounded-md border text-11 font-medium outline-none focus-visible:ring-1 focus-visible:ring-ring',
                realtimeStatus === 'disconnected'
                  ? 'bg-muted/70 text-muted-foreground border-border'
                  : 'bg-warning/15 text-warning border-warning/30',
              )}
            >
              {realtimeStatus === 'disconnected' ? (
                <CloudOff className="size-3 shrink-0" />
              ) : (
                <Loader2 className="size-3 shrink-0 animate-spin motion-reduce:animate-none" />
              )}
              <span>
                {realtimeStatus === 'disconnected' ? 'Sync paused' : 'Reconnecting'}
              </span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={8} className="max-w-[240px] text-xs">
            {realtimeStatus === 'disconnected'
              ? 'Realtime sync is paused. Local edits are preserved and will sync automatically when the connection returns.'
              : 'Connecting to realtime session. Local edits are preserved and will sync automatically.'}
          </TooltipContent>
        </Tooltip>
      )}

      {collaborators.length > 0 && (
        <div
          role="group"
          aria-label="Active collaborators"
          className="flex items-center -space-x-1.5 p-0.5"
        >
          {visibleCollaborators.map((c, index) => {
            const color = c.color || getCollaboratorColor(c.id);
            const initials = getInitials(c.name);
            const zIndex = visibleCollaborators.length - index;
            const canJump = canJumpCollaborator(c);

            return (
              <Tooltip key={c.id}>
                <TooltipTrigger asChild>
                  <Button variant="ghost"
                    type="button"
                    onClick={() => handleJump(c)}
                    aria-disabled={!canJump || undefined}
                    aria-label={`Collaborator ${c.name}, ${c.isOnline ? 'online' : 'idle'}${c.activeFile ? `, editing ${c.activeFile}` : ''}`}
                    style={{
                      borderColor: color,
                      zIndex,
                    }}
                    className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal hover:bg-background', 'relative size-7 rounded-full border-2 bg-background flex items-center justify-center shrink-0 outline-none transition-colors hover:z-30 focus-visible:ring-1 focus-visible:ring-ring',
                      canJump ? 'cursor-pointer' : 'cursor-default',
                    )}
                  >
                    {c.avatar ? (
                      <img
                        src={c.avatar}
                        alt={c.name}
                        className="size-full rounded-full object-cover"
                      />
                    ) : (
                      <span
                        style={{ backgroundColor: color }}
                        className="size-full rounded-full flex items-center justify-center font-semibold text-11 text-white tracking-wider"
                      >
                        {initials}
                      </span>
                    )}

                    {/* Connection Live Pulse Indicator */}
                    <span
                      title={c.isOnline ? 'Online' : 'Idle'}
                      className={cn(
                        'absolute -bottom-0.5 -right-0.5 size-2 rounded-full border border-background ring-1 ring-background',
                        c.isOnline
                          ? 'bg-success animate-pulse motion-reduce:animate-none'
                          : 'bg-warning',
                      )}
                    />

                    {/* Multi-Tab Count Badge */}
                    {c.tabCount > 1 && (
                      <span
                        title={`${c.tabCount} active browser tabs`}
                        className="absolute -top-1 -right-1 z-20 flex h-3.5 min-w-[14px] items-center justify-center rounded-sm bg-primary px-0.5 text-9 font-semibold text-primary-foreground ring-1 ring-background"
                      >
                        {c.tabCount}
                      </span>
                    )}
                  </Button>
                </TooltipTrigger>

                <TooltipContent
                  side="bottom"
                  align="center"
                  sideOffset={8}
                  className="max-w-[220px] p-2.5 space-y-1.5 text-xs bg-popover text-popover-foreground shadow-overlay border border-border"
                >
                  {/* Header: Name & Online Status */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground truncate max-w-[130px]">
                      {c.name}{c.isSelf ? ' (You)' : ''}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {c.tabCount > 1 && (
                        <span className="text-10 px-1 py-0.5 rounded-sm font-medium bg-muted text-muted-foreground">
                          {c.tabCount} tabs
                        </span>
                      )}
                      <span
                        className={cn(
                          'text-11 px-1.5 py-0.5 rounded-sm font-medium shrink-0',
                          c.isOnline
                            ? 'bg-success/15 text-success'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {c.isOnline ? 'Online' : 'Idle'}
                      </span>
                    </div>
                  </div>

                  {/* Email (if present) */}
                  {c.email && (
                    <div className="text-11 text-muted-foreground truncate">
                      {c.email}
                    </div>
                  )}

                  {/* Active Document & Cursor */}
                  <div className="flex items-center gap-1.5 text-muted-foreground text-11 pt-0.5 border-t border-border/40">
                    <FileCode className="size-3 shrink-0 text-foreground" />
                    <span className="truncate">{c.activeFile || 'Current Document'}</span>
                    {c.cursor && (
                      <span className="font-mono text-11 text-foreground font-semibold shrink-0 ml-auto">
                        L{c.cursor.line}:C{c.cursor.column}
                      </span>
                    )}
                  </div>

                  {!c.isSelf && Boolean(c.cursor || c.activeFileId) && (
                    <div className="text-10 text-muted-foreground/80">
                      Click to jump to cursor
                    </div>
                  )}
                </TooltipContent>
              </Tooltip>
            );
          })}

          {/* Overflow `+N` Popover */}
          {remainingCount > 0 && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost"
                  type="button"
                  aria-label={`+${remainingCount} more collaborators`}
                  className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative size-7 rounded-full border-2 border-background bg-muted hover:bg-muted/80 text-foreground font-semibold text-11 flex items-center justify-center shrink-0 cursor-pointer outline-none transition-colors hover:z-30 focus-visible:ring-1 focus-visible:ring-ring select-none"
                >
                  +{remainingCount}
                </Button>
              </PopoverTrigger>

              <PopoverContent
                align="end"
                side="bottom"
                sideOffset={8}
                className="w-72 max-w-[90vw] p-3 space-y-2 text-xs shadow-overlay border-border"
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-border">
                  <span className="font-medium text-foreground">
                    Active Collaborators ({collaborators.length})
                  </span>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
                  {collaborators.map((c) => {
                    const color = c.color || getCollaboratorColor(c.id);
                    const initials = getInitials(c.name);
                    const canJump = canJumpCollaborator(c);

                    return (
                      <Button variant="ghost"
                        key={c.id}
                        type="button"
                        aria-disabled={!canJump || undefined}
                        aria-label={canJump ? `Jump to ${c.name}` : `${c.name}${c.isSelf ? ' (You)' : ''}`}
                        onClick={() => handleJump(c)}
                        className={cn(
                          'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm text-left transition-colors',
                          canJump ? 'hover:bg-muted/60 cursor-pointer' : 'cursor-default',
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            style={{ borderColor: color }}
                            className="relative size-6 rounded-full border flex items-center justify-center shrink-0"
                          >
                            {c.avatar ? (
                              <img
                                src={c.avatar}
                                alt={c.name}
                                className="size-full rounded-full object-cover"
                              />
                            ) : (
                              <span
                                style={{ backgroundColor: color }}
                                className="size-full rounded-full flex items-center justify-center font-semibold text-9 text-white"
                              >
                                {initials}
                              </span>
                            )}
                            <span
                              className={cn(
                                'absolute -bottom-0.5 -right-0.5 size-1.5 rounded-full border border-background',
                                c.isOnline ? 'bg-success' : 'bg-warning',
                              )}
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-foreground truncate">
                              {c.name}{c.isSelf ? ' (You)' : ''}{c.tabCount > 1 ? ` (${c.tabCount} tabs)` : ''}
                            </div>
                            <div className="text-11 text-muted-foreground truncate flex items-center gap-1">
                              <span className="truncate">{c.activeFile || 'Document'}</span>
                              {c.cursor && (
                                <span className="font-mono text-foreground shrink-0">
                                  (L{c.cursor.line})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </Button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>
      )}
    </div>
  );
}

export default CollaboratorAvatarStack;
