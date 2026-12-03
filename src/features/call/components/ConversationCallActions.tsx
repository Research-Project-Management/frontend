'use client';

import React from 'react';
import { Phone, Video } from 'lucide-react';
import type { ConversationItem } from '@/features/chat/types/chat.types';
import { Button } from '@/shared/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { callController } from '../realtime/call-controller';
import { useCallStore } from '../store/call.store';

interface ConversationCallActionsProps {
  conversation: ConversationItem;
  compact?: boolean;
}

export function ConversationCallActions({
  conversation,
  compact = false,
}: ConversationCallActionsProps) {
  const phase = useCallStore((s) => s.phase);
  const activeCall = useCallStore((s) => s.activeCall);
  const huddle = useCallStore((s) => s.huddlesByConversation[conversation.id]);

  const isAlreadyInThisCall = activeCall?.conversationId === conversation.id;
  const isBusyElsewhere = phase !== 'idle' && !isAlreadyInThisCall;

  if (huddle && conversation.type !== 'direct') {
    const count = huddle.participants.length;
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isBusyElsewhere || isAlreadyInThisCall}
        onClick={() => void callController.joinHuddle(huddle.callId, huddle.callType)}
        className={cn(
          'rounded-md border-border bg-muted hover:bg-muted/80 text-foreground cursor-pointer shrink-0 gap-1.5',
          compact ? 'h-7 px-2 text-11' : 'h-8 px-2.5 text-12',
        )}
      >
        <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
        <span>{isAlreadyInThisCall ? `In call (${count})` : `Join (${count})`}</span>
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-0.5 shrink-0">
      <Tooltip delayDuration={150}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isBusyElsewhere || isAlreadyInThisCall}
            onClick={() => void callController.initiateCall(conversation.id, 'audio')}
            aria-label="Start voice call"
            className={cn(
              'rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0',
              compact ? 'size-7' : 'size-8',
            )}
          >
            <Phone className={compact ? 'size-3.5' : 'size-4'} strokeWidth={1.5} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Voice call</TooltipContent>
      </Tooltip>

      <Tooltip delayDuration={150}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isBusyElsewhere || isAlreadyInThisCall}
            onClick={() => void callController.initiateCall(conversation.id, 'video')}
            aria-label="Start video call"
            className={cn(
              'rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0',
              compact ? 'size-7' : 'size-8',
            )}
          >
            <Video className={compact ? 'size-3.5' : 'size-4'} strokeWidth={1.5} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Video call</TooltipContent>
      </Tooltip>
    </div>
  );
}
