'use client';

import React, { memo } from 'react';
import { Reply, Smile, FileText, Download } from 'lucide-react';
import { cn, formatBytes } from '@/shared/lib/utils';
import { ChatMessage, ChatAttachment } from '../types/chat.types';
import { resolveChatSenderName } from '../domain/chat.domain';
import {
  ExperimentRunAttachmentCard,
  isExperimentRunAttachment,
} from './ExperimentRunAttachmentCard';
import { CallMessageCard } from '@/features/call';
import { Button } from '@/shared/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';

interface MessageItemProps {
  message: ChatMessage;
  isSelf: boolean;
  onReply: (message: ChatMessage) => void;
  onReaction: (messageId: string, emoji: string) => void;
}

const COMMON_EMOJIS = ['👍', '❤️', '😂', '🎉', '🔥', '💡', '🚀', '👀'];

export const MessageItem = memo(function MessageItem({
  message,
  isSelf,
  onReply,
  onReaction,
}: MessageItemProps) {
  if (message.type === 'call') {
    return (
      <div id={`message-${message.id}`} className="px-4 py-1.5">
        <CallMessageCard message={message} isSelf={isSelf} />
      </div>
    );
  }

  const formattedTime = new Date(message.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  // Group reactions by emoji
  const reactionGroups = (message.reactions || []).reduce<Record<string, { count: number; userIds: string[] }>>(
    (acc, r) => {
      if (!acc[r.emoji]) {
        acc[r.emoji] = { count: 0, userIds: [] };
      }
      acc[r.emoji].count += 1;
      acc[r.emoji].userIds.push(r.userId);
      return acc;
    },
    {},
  );

  const attachments = Array.isArray(message.attachments)
    ? (message.attachments as ChatAttachment[])
    : [];

  return (
    <div
      id={`message-${message.id}`}
      className={cn(
        'group relative flex items-start gap-2.5 px-4 py-1.5 transition-colors',
        isSelf && 'flex-row-reverse',
      )}
    >
      {/* Sender Avatar */}
      <Avatar className="size-7 shrink-0 mt-0.5">
        <AvatarImage src={message.sender?.avatar || undefined} />
        <AvatarFallback className="text-11 font-medium bg-muted text-foreground">
          {(message.sender?.name || 'U').slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      {/* Message Body */}
      <div className={cn('flex flex-col max-w-[85%] sm:max-w-[72%] space-y-1', isSelf && 'items-end')}>
        {/* Sender Name & Timestamp */}
        <div className={cn('flex items-baseline gap-2', isSelf && 'flex-row-reverse')}>
          <span className="text-12 font-medium text-foreground leading-tight">
            {isSelf ? 'You' : message.sender?.name || 'User'}
          </span>
          <span className="text-muted-foreground text-11 font-mono tabular-nums">
            {formattedTime}
          </span>
        </div>

        {/* Reply Quote Banner (Click to jump to quoted message) */}
        {message.replyTo && (
          <Button variant="ghost"
            type="button"
            onClick={() => {
              const target = document.getElementById(`message-${message.replyTo?.id}`);
              if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                target.classList.add('bg-primary/10', 'ring-1', 'ring-primary/20');
                setTimeout(() => {
                  target.classList.remove('bg-primary/10', 'ring-1', 'ring-primary/20');
                }, 1500);
              }
            }}
            className="h-auto font-normal text-11 px-2.5 py-1 rounded-md bg-muted/80 hover:bg-muted border border-border/80 text-muted-foreground truncate max-w-full text-left cursor-pointer transition-colors inline-flex items-center gap-1.5"
            title="Jump to replied message"
          >
            <span className="font-medium text-foreground shrink-0">
              {resolveChatSenderName(message.replyTo.sender)}:
            </span>
            <span className="truncate">{message.replyTo.content}</span>
          </Button>
        )}

        {/* Message Content Bubble + Adjacent Hover Actions */}
        {message.content && message.content.trim().length > 0 && (
          <div className={cn('flex items-center gap-1.5', isSelf && 'flex-row-reverse')}>
            <div
              className={cn(
                'px-3 py-1.5 rounded-lg text-13 leading-relaxed whitespace-pre-wrap break-words',
                isSelf
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-foreground',
              )}
            >
              {message.content}
            </div>

            {/* Hover / Touch Actions right next to bubble */}
            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0">
              <Button variant="ghost" size="icon-xs"
                type="button"
                onClick={() => onReply(message)}
                className="relative size-6 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                title="Reply"
                aria-label="Reply"
              >
                <Reply className="size-3.5" />
              </Button>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon-xs"
                    type="button"
                    className="relative size-6 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                    title="Add reaction"
                    aria-label="Add reaction"
                  >
                    <Smile className="size-3.5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-1.5 flex gap-1 bg-popover border border-border shadow-overlay rounded-md">
                  {COMMON_EMOJIS.map((emoji) => (
                    <Button variant="ghost" size="icon-sm"
                      key={emoji}
                      type="button"
                      aria-label={`React with ${emoji}`}
                      onClick={() => onReaction(message.id, emoji)}
                      className="size-7 flex items-center justify-center text-sm rounded-sm hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {emoji}
                    </Button>
                  ))}
                </PopoverContent>
              </Popover>
            </div>
          </div>
        )}

        {/* Attachments Preview */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {attachments.map((att, idx) => {
              if (isExperimentRunAttachment(att)) {
                return (
                  <ExperimentRunAttachmentCard
                    key={att.id || idx}
                    attachment={att}
                  />
                );
              }

              const isImg =
                att.type === 'image' ||
                att.type?.startsWith('image/') ||
                att.mimeType?.startsWith('image/') ||
                /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i.test(att.url || att.name);

              const formattedSize = att.size ? formatBytes(att.size) : null;

              if (isImg) {
                return (
                  <div key={att.id || idx} className="group/img relative block max-w-sm rounded-md overflow-hidden border border-border bg-muted/20">
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden hover:opacity-95 transition-opacity"
                    >
                      <img
                        src={att.url}
                        alt={att.name || 'Image attachment'}
                        className="max-h-64 max-w-full object-contain rounded-md"
                        loading="lazy"
                      />
                    </a>
                    {formattedSize && (
                      <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-sm bg-background/80 backdrop-blur-xs text-10 font-mono text-muted-foreground border border-border/60">
                        {formattedSize}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <a
                  key={att.id || idx}
                  href={att.url}
                  target="_blank"
                  rel="noreferrer"
                  download={att.name}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-md border border-border bg-background hover:bg-muted text-12 transition-colors max-w-xs group/file"
                >
                  <div className="size-8 rounded bg-muted/80 flex items-center justify-center shrink-0 border border-border/60">
                    <FileText className="size-4 text-primary" />
                  </div>
                  <div className="flex flex-col min-w-0 pr-1">
                    <span className="truncate font-medium text-foreground text-12">
                      {att.name}
                    </span>
                    {formattedSize && (
                      <span className="text-11 text-muted-foreground font-mono">
                        {formattedSize}
                      </span>
                    )}
                  </div>
                  <Download className="size-3.5 text-muted-foreground group-hover/file:text-foreground shrink-0 ml-auto transition-colors" />
                </a>
              );
            })}
          </div>
        )}

        {/* Emoji Reaction Badges */}
        {Object.entries(reactionGroups).length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {Object.entries(reactionGroups).map(([emoji, data]) => (
              <Button variant="ghost"
                key={emoji}
                onClick={() => onReaction(message.id, emoji)}
                className="h-auto font-normal whitespace-normal flex items-center gap-1 px-1.5 py-0.5 rounded-full text-11 bg-muted hover:bg-muted/80 border border-border transition-colors cursor-pointer"
              >
                <span>{emoji}</span>
                <span className="font-mono font-medium text-muted-foreground text-11 tabular-nums">{data.count}</span>
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
