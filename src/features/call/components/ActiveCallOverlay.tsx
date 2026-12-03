'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
  Wifi,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useChatStore } from '@/features/chat/store/chat.store';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { formatCallTimer } from '../domain/call-glare.domain';
import { useCallElapsedSeconds } from '../hooks/use-call-elapsed';
import { callController } from '../realtime/call-controller';
import { useCallStore } from '../store/call.store';
import { MediaVideoTile } from './MediaVideoTile';

interface MediaDeviceOption {
  deviceId: string;
  label: string;
}

export function ActiveCallOverlay() {
  const { user } = useAuth();
  const phase = useCallStore((s) => s.phase);
  const viewMode = useCallStore((s) => s.viewMode);
  const activeCall = useCallStore((s) => s.activeCall);
  const localMedia = useCallStore((s) => s.localMedia);
  const localStream = useCallStore((s) => s.localStream);
  const screenStream = useCallStore((s) => s.screenStream);
  const localSpeaking = useCallStore((s) => s.localSpeaking);
  const remotePeers = useCallStore((s) => s.remotePeers);
  const networkQuality = useCallStore((s) => s.networkQuality);
  const connectedAtMs = useCallStore((s) => s.connectedAtMs);
  const setViewMode = useCallStore((s) => s.setViewMode);
  const setLocalMedia = useCallStore((s) => s.setLocalMedia);

  const setFloatingChatOpen = useChatStore((s) => s.setFloatingChatOpen);

  const [audioInputs, setAudioInputs] = useState<MediaDeviceOption[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceOption[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceOption[]>([]);

  const isVisible =
    viewMode === 'overlay' &&
    Boolean(activeCall) &&
    phase !== 'idle' &&
    phase !== 'ringing_incoming';

  const elapsedSeconds = useCallElapsedSeconds(connectedAtMs, isVisible);

  const refreshDevices = React.useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    let devices: MediaDeviceInfo[];
    try {
      devices = await navigator.mediaDevices.enumerateDevices();
    } catch (_err) {
      // Ignore enumerateDevices errors on restricted browsers
      return;
    }
    setAudioInputs(
      devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        })),
    );
    setVideoInputs(
      devices
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        })),
    );
    setAudioOutputs(
      devices
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Speaker ${idx + 1}`,
        })),
    );
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    const id = setTimeout(() => {
      void refreshDevices();
    }, 0);
    return () => clearTimeout(id);
  }, [isVisible, refreshDevices]);

  const userId = user?.id;
  const remoteParticipants = useMemo(() => {
    if (!activeCall || !userId) return [];
    return activeCall.participants.filter((p) => p.userId !== userId);
  }, [activeCall, userId]);

  const activeScreenShare = useMemo(() => {
    if (localMedia.screenSharing && screenStream) {
      return {
        name: (user as { name?: string })?.name || 'You',
        stream: screenStream,
        isLocal: true,
      };
    }
    for (const p of remoteParticipants) {
      const media = remotePeers[p.userId];
      if (media?.screenSharing && media.screenStream) {
        return {
          name: p.name,
          stream: media.screenStream,
          isLocal: false,
        };
      }
    }
    return null;
  }, [localMedia.screenSharing, screenStream, remoteParticipants, remotePeers, user]);

  if (!isVisible || !activeCall) {
    return null;
  }

  const selfName =
    (user as { name?: string; email?: string })?.name ||
    (user as { email?: string })?.email?.split('@')[0] ||
    'You';
  const selfAvatar = (user as { avatar?: string | null })?.avatar || null;

  const statusText =
    phase === 'initiating'
      ? 'Starting...'
      : phase === 'ringing_outgoing'
      ? 'Calling...'
      : phase === 'connecting'
      ? 'Connecting...'
      : phase === 'reconnecting'
      ? 'Reconnecting...'
      : formatCallTimer(elapsedSeconds);

  const networkBadgeColor =
    networkQuality === 'good'
      ? 'text-emerald-600 dark:text-emerald-400'
      : networkQuality === 'fair'
      ? 'text-amber-600 dark:text-amber-400'
      : networkQuality === 'poor'
      ? 'text-destructive'
      : 'text-muted-foreground';

  const gridColsClass =
    remoteParticipants.length <= 1
      ? 'grid-cols-1'
      : remoteParticipants.length <= 3
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-2 lg:grid-cols-3';

  return (
    <div
      role="dialog"
      aria-label={`Call with ${activeCall.conversationName}`}
      className="fixed inset-0 z-50 flex flex-col bg-background select-none animate-in fade-in duration-150"
    >
      {/* Topbar */}
      <header className="h-11 shrink-0 border-b border-border px-4 flex items-center justify-between bg-background">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-13 font-semibold text-foreground truncate">
            {activeCall.conversationName}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-muted border border-border text-11 font-mono tabular-nums text-foreground shrink-0">
            {statusText}
          </span>
          {networkQuality !== 'unknown' && (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-11 font-medium shrink-0',
                networkBadgeColor,
              )}
              title={`Network quality: ${networkQuality}`}
            >
              <Wifi className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span className="hidden sm:inline capitalize">{networkQuality}</span>
            </span>
          )}
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setViewMode('pip')}
              aria-label="Minimize call"
              className="size-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
            >
              <Minimize2 className="size-4" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Minimize (Picture-in-Picture)</TooltipContent>
        </Tooltip>
      </header>

      {/* Main Stage */}
      <div className="flex-1 min-h-0 p-4 bg-muted/40 relative flex flex-col gap-3 overflow-hidden">
        {activeScreenShare ? (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
            <MediaVideoTile
              name={activeScreenShare.name}
              stream={activeScreenShare.stream}
              isLocal={activeScreenShare.isLocal}
              isScreen
              micEnabled
              camEnabled
              speaking={false}
              className="flex-1 min-h-0"
            />
            <div className="flex lg:flex-col gap-2 lg:w-56 shrink-0 overflow-auto">
              {remoteParticipants.map((p) => {
                const media = remotePeers[p.userId];
                return (
                  <MediaVideoTile
                    key={p.userId}
                    name={p.name}
                    avatar={p.avatar}
                    stream={media?.stream ?? null}
                    micEnabled={media?.micEnabled ?? p.micEnabled}
                    camEnabled={media?.camEnabled ?? p.camEnabled}
                    speaking={media?.speaking ?? false}
                    audioOutputId={localMedia.audioOutputId}
                    compact
                    className="h-32 w-44 lg:w-full shrink-0"
                  />
                );
              })}
              <MediaVideoTile
                name={selfName}
                avatar={selfAvatar}
                stream={localStream}
                isLocal
                micEnabled={localMedia.micEnabled}
                camEnabled={localMedia.camEnabled}
                speaking={localSpeaking}
                compact
                className="h-32 w-44 lg:w-full shrink-0"
              />
            </div>
          </div>
        ) : (
          <div className={cn('flex-1 min-h-0 grid gap-3 relative', gridColsClass)}>
            {remoteParticipants.length === 0 ? (
              <MediaVideoTile
                name={activeCall.conversationName}
                stream={null}
                micEnabled
                camEnabled={false}
                speaking={false}
                className="size-full"
              />
            ) : (
              remoteParticipants.map((p) => {
                const media = remotePeers[p.userId];
                return (
                  <MediaVideoTile
                    key={p.userId}
                    name={p.name}
                    avatar={p.avatar}
                    stream={media?.stream ?? null}
                    micEnabled={media?.micEnabled ?? p.micEnabled}
                    camEnabled={media?.camEnabled ?? p.camEnabled}
                    speaking={media?.speaking ?? false}
                    audioOutputId={localMedia.audioOutputId}
                    className="size-full min-h-[200px]"
                  />
                );
              })
            )}

            {/* Self preview tile */}
            <MediaVideoTile
              name={selfName}
              avatar={selfAvatar}
              stream={localStream}
              isLocal
              micEnabled={localMedia.micEnabled}
              camEnabled={localMedia.camEnabled}
              speaking={localSpeaking}
              compact
              className="absolute bottom-3 right-3 z-10 h-32 w-44 sm:h-36 sm:w-52 shadow-raised-200"
            />
          </div>
        )}
      </div>

      {/* Control Dock */}
      <footer className="h-16 shrink-0 border-t border-border bg-background px-4 flex items-center justify-center gap-2">
        {/* Mic + Selector */}
        <div className="inline-flex items-center rounded-md border border-border bg-background shadow-2xs">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => callController.toggleMic()}
            aria-label={localMedia.micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            className={cn(
              'h-9 px-3 rounded-r-none cursor-pointer',
              !localMedia.micEnabled && 'bg-destructive/10 text-destructive hover:bg-destructive/15',
            )}
          >
            {localMedia.micEnabled ? (
              <Mic className="size-4" strokeWidth={1.75} />
            ) : (
              <MicOff className="size-4" strokeWidth={1.75} />
            )}
          </Button>
          <DropdownMenu onOpenChange={(open) => open && void refreshDevices()}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Audio devices"
                className="h-9 w-7 rounded-l-none border-l border-border cursor-pointer"
              >
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="w-60">
              <DropdownMenuLabel className="text-11 text-muted-foreground">
                Microphone
              </DropdownMenuLabel>
              {audioInputs.map((d) => (
                <DropdownMenuItem
                  key={d.deviceId}
                  onClick={() => void callController.switchAudioInput(d.deviceId)}
                  className={cn(
                    'text-12 truncate',
                    localMedia.audioInputId === d.deviceId && 'bg-muted font-medium',
                  )}
                >
                  {d.label}
                </DropdownMenuItem>
              ))}
              {audioOutputs.length > 0 && (
                <>
                  <DropdownMenuLabel className="text-11 text-muted-foreground mt-1">
                    Speaker
                  </DropdownMenuLabel>
                  {audioOutputs.map((d) => (
                    <DropdownMenuItem
                      key={d.deviceId}
                      onClick={() => setLocalMedia({ audioOutputId: d.deviceId })}
                      className={cn(
                        'text-12 truncate',
                        localMedia.audioOutputId === d.deviceId && 'bg-muted font-medium',
                      )}
                    >
                      {d.label}
                    </DropdownMenuItem>
                  ))}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Camera + Selector */}
        <div className="inline-flex items-center rounded-md border border-border bg-background shadow-2xs">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void callController.toggleCamera()}
            aria-label={localMedia.camEnabled ? 'Turn off camera' : 'Turn on camera'}
            className={cn(
              'h-9 px-3 rounded-r-none cursor-pointer',
              !localMedia.camEnabled && 'text-muted-foreground',
            )}
          >
            {localMedia.camEnabled ? (
              <Video className="size-4" strokeWidth={1.75} />
            ) : (
              <VideoOff className="size-4" strokeWidth={1.75} />
            )}
          </Button>
          <DropdownMenu onOpenChange={(open) => open && void refreshDevices()}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Camera devices"
                className="h-9 w-7 rounded-l-none border-l border-border cursor-pointer"
              >
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="w-60">
              <DropdownMenuLabel className="text-11 text-muted-foreground">
                Camera
              </DropdownMenuLabel>
              {videoInputs.map((d) => (
                <DropdownMenuItem
                  key={d.deviceId}
                  onClick={() => void callController.switchVideoInput(d.deviceId)}
                  className={cn(
                    'text-12 truncate',
                    localMedia.videoInputId === d.deviceId && 'bg-muted font-medium',
                  )}
                >
                  {d.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Screen share */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void callController.toggleScreenShare()}
              aria-label={localMedia.screenSharing ? 'Stop sharing screen' : 'Share screen'}
              className={cn(
                'size-9 rounded-md border-border cursor-pointer shadow-2xs',
                localMedia.screenSharing && 'bg-primary text-primary-foreground border-primary hover:bg-primary-hover',
              )}
            >
              <MonitorUp className="size-4" strokeWidth={1.75} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">
            {localMedia.screenSharing ? 'Stop sharing screen' : 'Share screen'}
          </TooltipContent>
        </Tooltip>

        {/* Open chat alongside call */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => {
                setViewMode('pip');
                setFloatingChatOpen(true);
              }}
              aria-label="Open chat while in call"
              className="size-9 rounded-md border-border bg-background hover:bg-muted cursor-pointer shadow-2xs"
            >
              <MessageSquare className="size-4" strokeWidth={1.75} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">Open chat</TooltipContent>
        </Tooltip>

        {/* Hang up */}
        <Button
          type="button"
          onClick={() => void callController.leaveOrEndCall(false)}
          aria-label="End call"
          className="h-9 px-4 rounded-md bg-destructive text-white hover:bg-destructive/90 cursor-pointer ml-1"
        >
          <PhoneOff className="size-4 mr-1.5 shrink-0" strokeWidth={1.75} />
          <span className="text-13 font-medium">
            {activeCall.mode === 'huddle' ? 'Leave' : 'End'}
          </span>
        </Button>
      </footer>
    </div>
  );
}
