'use client';

import React from 'react';
import { Maximize2, Mic, MicOff, PhoneOff } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { formatCallTimer } from '../domain/call-glare.domain';
import { useCallElapsedSeconds } from '../hooks/use-call-elapsed';
import { callController } from '../realtime/call-controller';
import { useCallStore } from '../store/call.store';
import { MediaVideoTile } from './MediaVideoTile';

export function CallPipDock() {
  const { user } = useAuth();
  const phase = useCallStore((s) => s.phase);
  const viewMode = useCallStore((s) => s.viewMode);
  const activeCall = useCallStore((s) => s.activeCall);
  const activeInAnotherTab = useCallStore((s) => s.activeInAnotherTab);
  const localMedia = useCallStore((s) => s.localMedia);
  const remotePeers = useCallStore((s) => s.remotePeers);
  const connectedAtMs = useCallStore((s) => s.connectedAtMs);
  const setViewMode = useCallStore((s) => s.setViewMode);

  const showPip =
    viewMode === 'pip' &&
    Boolean(activeCall) &&
    phase !== 'idle' &&
    phase !== 'ringing_incoming';

  const elapsedSeconds = useCallElapsedSeconds(connectedAtMs, showPip);

  if (!showPip && activeInAnotherTab) {
    return (
      <div className="fixed bottom-5 left-4 md:left-14 z-50 flex items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2 shadow-raised-200 select-none">
        <span className="size-2 rounded-full bg-primary animate-pulse shrink-0" />
        <span className="text-12 font-medium text-foreground truncate max-w-[200px]">
          In call: {activeInAnotherTab.conversationName} (another tab)
        </span>
      </div>
    );
  }

  if (!showPip || !activeCall) {
    return null;
  }

  const firstRemote = activeCall.participants.find((p) => p.userId !== user?.id);
  const remoteMedia = firstRemote ? remotePeers[firstRemote.userId] : undefined;
  const hasRemoteVideo =
    Boolean(remoteMedia?.camEnabled || remoteMedia?.screenSharing) &&
    Boolean(remoteMedia?.screenStream || remoteMedia?.stream);

  return (
    <div
      role="region"
      aria-label="Minimized call bar"
      className="fixed bottom-5 left-4 md:left-14 z-50 w-72 rounded-lg border border-border bg-background shadow-raised-200 overflow-hidden select-none animate-in fade-in slide-in-from-bottom-2 duration-150"
    >
      {/* Keep remote audio playing while minimized */}
      {activeCall.participants
        .filter((p) => p.userId !== user?.id)
        .map((p) => {
          const media = remotePeers[p.userId];
          if (!media?.stream) return null;
          return (
            <MediaVideoTile
              key={p.userId}
              name={p.name}
              avatar={p.avatar}
              stream={media.screenStream ?? media.stream}
              isScreen={Boolean(media.screenStream)}
              micEnabled={media.micEnabled}
              camEnabled={hasRemoteVideo && p.userId === firstRemote?.userId}
              speaking={media.speaking}
              audioOutputId={localMedia.audioOutputId}
              compact
              className={
                hasRemoteVideo && p.userId === firstRemote?.userId
                  ? 'h-36 w-full rounded-none border-0 border-b border-border'
                  : 'sr-only size-0'
              }
            />
          );
        })}

      <div className="px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {!hasRemoteVideo && (
            <Avatar className="size-7 shrink-0">
              <AvatarImage src={firstRemote?.avatar || undefined} />
              <AvatarFallback className="text-11 font-medium bg-muted text-foreground">
                {activeCall.conversationName.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          )}
          <div className="min-w-0">
            <p className="text-12 font-semibold text-foreground truncate">
              {activeCall.conversationName}
            </p>
            <p className="text-11 font-mono tabular-nums text-muted-foreground">
              {phase === 'connected' ? formatCallTimer(elapsedSeconds) : 'Connecting...'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => callController.toggleMic()}
            aria-label={localMedia.micEnabled ? 'Mute' : 'Unmute'}
            className={cn(
              'size-7 rounded-md cursor-pointer',
              !localMedia.micEnabled && 'bg-destructive/10 text-destructive',
            )}
          >
            {localMedia.micEnabled ? (
              <Mic className="size-3.5" strokeWidth={1.75} />
            ) : (
              <MicOff className="size-3.5" strokeWidth={1.75} />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setViewMode('overlay')}
            aria-label="Expand call"
            className="size-7 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Maximize2 className="size-3.5" strokeWidth={1.75} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void callController.leaveOrEndCall(false)}
            aria-label="End call"
            className="size-7 rounded-md text-destructive hover:bg-destructive/10 cursor-pointer"
          >
            <PhoneOff className="size-3.5" strokeWidth={1.75} />
          </Button>
        </div>
      </div>
    </div>
  );
}
