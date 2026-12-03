'use client';

import React, { useEffect, useRef } from 'react';
import { MicOff, MonitorUp } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';

interface MediaVideoTileProps {
  name: string;
  avatar?: string | null;
  stream: MediaStream | null;
  isLocal?: boolean;
  isScreen?: boolean;
  micEnabled: boolean;
  camEnabled: boolean;
  speaking: boolean;
  audioOutputId?: string | null;
  className?: string;
  compact?: boolean;
}

export function MediaVideoTile({
  name,
  avatar,
  stream,
  isLocal = false,
  isScreen = false,
  micEnabled,
  camEnabled,
  speaking,
  audioOutputId,
  className,
  compact = false,
}: MediaVideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasLiveVideo =
    Boolean(stream) &&
    (isScreen || camEnabled) &&
    (stream?.getVideoTracks().some((t) => t.readyState === 'live') ?? false);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.srcObject = hasLiveVideo ? stream : null;
    }
  }, [stream, hasLiveVideo]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || isLocal || isScreen) return;
    audioEl.srcObject = stream;
    if (
      audioOutputId &&
      typeof (audioEl as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }).setSinkId === 'function'
    ) {
      void (audioEl as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> })
        .setSinkId(audioOutputId)
        .catch(() => undefined);
    }
  }, [stream, isLocal, isScreen, audioOutputId]);

  return (
    <div
      className={cn(
        'relative flex items-center justify-center overflow-hidden rounded-lg border bg-background select-none transition-shadow',
        speaking ? 'border-primary ring-2 ring-primary/30' : 'border-border',
        className,
      )}
    >
      {!isLocal && !isScreen && (
        <audio ref={audioRef} autoPlay playsInline className="hidden" />
      )}

      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
          className={cn(
            'size-full object-cover',
            isScreen && 'object-contain bg-muted',
            isLocal && !isScreen && 'scale-x-[-1]',
          )}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2.5 p-4">
          <div
            className={cn(
              'rounded-full p-1 transition-all duration-150',
              speaking ? 'ring-2 ring-primary bg-primary/10' : 'ring-1 ring-border',
            )}
          >
            <Avatar className={compact ? 'size-12' : 'size-20'}>
              <AvatarImage src={avatar || undefined} />
              <AvatarFallback
                className={cn(
                  'font-semibold bg-muted text-foreground',
                  compact ? 'text-14' : 'text-20',
                )}
              >
                {name.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </div>
          {!compact && (
            <span className="text-13 font-medium text-foreground truncate max-w-[200px]">
              {name}
            </span>
          )}
        </div>
      )}

      {/* Participant status pill */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
        <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/90 px-2 py-0.5 text-11 font-medium text-foreground backdrop-blur-xs min-w-0 max-w-full">
          {isScreen && <MonitorUp className="size-3 text-primary shrink-0" strokeWidth={1.75} />}
          <span className="truncate">{isLocal ? `${name} (You)` : name}</span>
        </div>
        {!micEnabled && !isScreen && (
          <div className="flex size-6 items-center justify-center rounded-md border border-border bg-background/90 text-destructive shrink-0">
            <MicOff className="size-3.5" strokeWidth={1.75} />
          </div>
        )}
      </div>
    </div>
  );
}
