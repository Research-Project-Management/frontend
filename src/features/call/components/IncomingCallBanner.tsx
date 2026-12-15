'use client';

import React, { useState } from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { callController } from '../realtime/call-controller';
import { useCallStore } from '../store/call.store';

export function IncomingCallBanner() {
  const phase = useCallStore((s) => s.phase);
  const incomingCall = useCallStore((s) => s.incomingCall);
  const [accepting, setAccepting] = useState(false);

  const accept = (audioOnly: boolean) => {
    if (accepting) return;
    setAccepting(true);
    void callController
      .acceptIncomingCall(audioOnly)
      .finally(() => setAccepting(false));
  };

  if (phase !== 'ringing_incoming' || !incomingCall) {
    return null;
  }

  const initiator = incomingCall.participants.find(
    (p) => p.userId === incomingCall.initiatorId,
  );
  const callerName = initiator?.name || incomingCall.conversationName;
  const callerAvatar = initiator?.avatar || undefined;
  const isVideo = incomingCall.callType === 'video';

  return (
    <div
      role="dialog"
      aria-label="Incoming call"
      className="fixed top-14 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-background p-3.5 shadow-raised-200 animate-in fade-in slide-in-from-top-2 duration-150 select-none"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative shrink-0">
          <Avatar className="size-10">
            <AvatarImage src={callerAvatar} />
            <AvatarFallback className="text-13 font-semibold bg-muted text-foreground">
              {callerName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-primary ring-2 ring-background animate-pulse" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-13 font-semibold text-foreground truncate" title={callerName}>
            {callerName}
          </p>
          <p className="text-11 text-muted-foreground flex items-center gap-1">
            {isVideo ? (
              <Video className="size-3 shrink-0" strokeWidth={1.75} />
            ) : (
              <Phone className="size-3 shrink-0" strokeWidth={1.75} />
            )}
            <span>{isVideo ? 'Incoming video call' : 'Incoming voice call'}</span>
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void callController.rejectIncomingCall()}
          className="h-8 px-2.5 text-12 border-border text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
        >
          <PhoneOff className="size-3.5 mr-1.5 shrink-0" strokeWidth={1.75} />
          Decline
        </Button>

        {isVideo && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={accepting}
            onClick={() => accept(true)}
            className="h-8 px-2.5 text-12 border-border bg-background hover:bg-muted cursor-pointer"
            title="Answer with audio only"
          >
            <Phone className="size-3.5 mr-1.5 shrink-0" strokeWidth={1.75} />
            Audio
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          disabled={accepting}
          onClick={() => accept(false)}
          className="h-8 px-3 text-12 bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer"
        >
          {isVideo ? (
            <Video className="size-3.5 mr-1.5 shrink-0" strokeWidth={1.75} />
          ) : (
            <Phone className="size-3.5 mr-1.5 shrink-0" strokeWidth={1.75} />
          )}
          Accept
        </Button>
      </div>
    </div>
  );
}
