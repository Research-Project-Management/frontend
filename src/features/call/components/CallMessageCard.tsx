'use client';

import React from 'react';
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { ChatMessage } from '@/features/chat/types/chat.types';
import { Button } from '@/shared/components/ui/button';
import { formatCallTimer } from '../domain/call-glare.domain';
import { callController } from '../realtime/call-controller';
import type { CallLogAttachmentMeta } from '../types/call.types';

interface CallMessageCardProps {
  message: ChatMessage;
  isSelf: boolean;
}

export function CallMessageCard({ message, isSelf }: CallMessageCardProps) {
  const meta = Array.isArray(message.attachments)
    ? (message.attachments.find(
        (a) => (a as Partial<CallLogAttachmentMeta>)?.type === 'call',
      ) as CallLogAttachmentMeta | undefined)
    : undefined;

  const isVideo = meta?.callType === 'video';
  const isMissed =
    meta?.status === 'missed' ||
    meta?.status === 'declined' ||
    meta?.status === 'busy';

  const Icon = isMissed
    ? PhoneMissed
    : isVideo
    ? Video
    : isSelf
    ? PhoneOutgoing
    : PhoneIncoming;

  const durationText =
    meta && meta.durationSeconds > 0
      ? formatCallTimer(meta.durationSeconds)
      : null;
  const createdAt = new Date(message.createdAt);
  const callTime = Number.isNaN(createdAt.getTime())
    ? null
    : createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 max-w-xs select-none',
        isSelf && 'ml-auto',
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={cn(
            'size-8 rounded-md border border-border flex items-center justify-center shrink-0',
            isMissed ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground',
          )}
        >
          <Icon className="size-4 shrink-0" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <p className="text-12 font-medium text-foreground truncate">
            {message.content || (isVideo ? 'Video call' : 'Voice call')}
          </p>
          {(durationText || callTime) && (
            <div className="flex items-center gap-2">
              {durationText && (
                <span className="text-11 font-mono tabular-nums text-muted-foreground">
                  {durationText}
                </span>
              )}
              {callTime && (
                <time
                  dateTime={message.createdAt}
                  className="text-11 text-muted-foreground"
                >
                  {callTime}
                </time>
              )}
            </div>
          )}
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() =>
          void callController.initiateCall(
            message.conversationId,
            isVideo ? 'video' : 'audio',
          )
        }
        className="h-7 px-2 text-11 border border-border bg-background hover:bg-muted cursor-pointer shrink-0"
      >
        <Phone className="size-3 mr-1 shrink-0" strokeWidth={1.75} />
        Call back
      </Button>
    </div>
  );
}
