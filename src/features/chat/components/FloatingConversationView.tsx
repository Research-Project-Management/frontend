'use client';

import React, { KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Send,
  Smile,
  X,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { Input } from '@/shared/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { ChatResourcePickerDialog } from './ChatResourcePickerDialog';
import { useInfiniteMessages, useSendMessage } from '../hooks/use-chat-queries';
import { useChatSocket } from '../realtime/useChatRealtime';
import { ChatAttachment, ConversationItem } from '../types/chat.types';
import { chatService } from '../services/chat.service';

const QUICK_CHAT_EMOJIS = ['👍', '❤️', '😂', '🎉', '🔥', '💡', '🚀', '👀', '✨', '👏'];

export function FloatingConversationView({
  conversation,
  currentUserId,
}: {
  conversation: ConversationItem;
  currentUserId?: string;
}) {
  const [content, setContent] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isResourcePickerOpen, setIsResourcePickerOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { data, isLoading, isError, error } = useInfiniteMessages(conversation.id);
  const { emitTyping, sendSocketMessage } = useChatSocket(conversation.id);
  const sendMessageMutation = useSendMessage(conversation.id, sendSocketMessage);
  const typingDebounceRef = useRef<NodeJS.Timeout | null>(null);

  const flatMessages = useMemo(() => {
    if (!data?.pages) return [];
    const all = data.pages.flatMap((page) => page.messages);
    return [...all].reverse();
  }, [data]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [flatMessages.length]);

  useEffect(() => () => {
    if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
  }, []);

  const handleSend = () => {
    const trimmed = content.trim();
    if ((!trimmed && pendingAttachments.length === 0) || isUploading || sendMessageMutation.isPending) return;
    if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
    emitTyping(false);
    const attachments = pendingAttachments;
    const messageType = attachments.length > 0
      ? attachments.every((attachment) => attachment.type === 'image') ? 'image' : 'file'
      : 'text';
    sendMessageMutation.mutate(
      { content: trimmed, type: messageType, attachments },
      { onError: () => setContent((current) => current || trimmed) },
    );
    setContent('');
    setPendingAttachments([]);
    requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    });
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setContent(value);
    if (value.trim().length > 0) {
      emitTyping(true);
      if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
      typingDebounceRef.current = setTimeout(() => emitTyping(false), 1500);
    } else {
      if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
      emitTyping(false);
    }
  };

  const handleBlur = () => {
    if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
    emitTyping(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      handleSend();
    }
  };

  const handleUpload = async (files: File[]) => {
    if (!files.length) return;
    setUploadError(null);
    setIsUploading(true);
    try {
      const uploaded = await Promise.all(files.map((file) => chatService.uploadChatFile(conversation.id, file)));
      setPendingAttachments((current) => [...current, ...uploaded]);
    } catch (uploadErrorValue: unknown) {
      setUploadError(uploadErrorValue instanceof Error ? uploadErrorValue.message : 'Unable to upload attachment.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 sidebar-scrollbar">
        {isLoading ? (
          <div className="h-full flex items-center justify-center py-10"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
        ) : isError ? (
          <div className="h-full flex items-center justify-center p-4"><ErrorState title="Unable to load messages" description="Could not load message history." error={error} /></div>
        ) : flatMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center p-4"><EmptyState variant="chat" isCompact title="No messages yet" description="Send a message to start the conversation." /></div>
        ) : flatMessages.map((message) => {
          const isSelf = message.senderId === currentUserId;
          return (
            <div key={message.id} className={cn('flex flex-col max-w-[85%] space-y-0.5', isSelf ? 'ml-auto items-end' : 'mr-auto items-start')}>
              {!isSelf && <span className="text-11 text-muted-foreground px-1 truncate">{message.sender?.name || 'User'}</span>}
              <div className={cn('px-2.5 py-1.5 rounded-md text-12 leading-relaxed whitespace-pre-wrap break-words', isSelf ? 'bg-background border border-border text-foreground' : 'bg-muted border border-border/50 text-foreground')}>
                {message.content}
              </div>
            </div>
          );
        })}
      </div>
      <div className="px-2.5 pb-2.5 pt-1 flex flex-col gap-1.5 shrink-0">
        {pendingAttachments.length > 0 && (
          <div className="flex flex-wrap gap-1 px-0.5">
            {pendingAttachments.map((attachment) => (
              <button key={`${attachment.id}-${attachment.name}`} type="button" onClick={() => setPendingAttachments((current) => current.filter((item) => item !== attachment))} className="inline-flex max-w-full items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-11 text-foreground hover:bg-muted/80 cursor-pointer" title="Remove attachment">
                <FileText className="size-3 shrink-0 text-muted-foreground" /><span className="max-w-[180px] truncate">{attachment.name}</span><X className="size-3 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
        {uploadError && <p className="px-0.5 text-11 text-destructive" role="alert">{uploadError}</p>}
        <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(event) => { if (event.target.files) void handleUpload(Array.from(event.target.files)); event.target.value = ''; }} />
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="absolute left-1 top-1/2 z-10 size-6 -translate-y-1/2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring" aria-label="Add attachment"><Plus className="size-4 shrink-0" strokeWidth={1.75} /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="w-48">
                <DropdownMenuItem onSelect={() => fileInputRef.current?.click()}><Paperclip className="size-3.5 mr-2 text-muted-foreground" /><span>Upload file or image</span></DropdownMenuItem>
                {conversation.spaceId && <DropdownMenuItem onSelect={() => setIsResourcePickerOpen(true)}><FileText className="size-3.5 mr-2 text-muted-foreground" /><span>Attach from space</span></DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
            <Input type="text" aria-label="Type a message" value={content} onChange={handleChange} onBlur={handleBlur} onKeyDown={handleKeyDown} placeholder="Type a message..." className="h-8 w-full px-2.5 pl-9 text-12 font-normal rounded-md bg-muted/40 border-0 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-0 focus:border-0 transition-colors" autoFocus />
          </div>
          <Popover>
            <PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Add emoji"><Smile className="size-4" strokeWidth={1.75} /></Button></PopoverTrigger>
            <PopoverContent align="end" side="top" className="w-auto rounded-md border border-border bg-popover p-2 shadow-overlay"><div className="grid grid-cols-5 gap-1">{QUICK_CHAT_EMOJIS.map((emoji) => <Button key={emoji} type="button" variant="ghost" size="icon-sm" aria-label={`Insert emoji ${emoji}`} onClick={() => setContent((current) => current + emoji)} className="size-7 rounded-sm text-sm hover:bg-muted">{emoji}</Button>)}</div></PopoverContent>
          </Popover>
          <Tooltip delayDuration={150}>
            <TooltipTrigger asChild><Button size="icon" disabled={(!content.trim() && pendingAttachments.length === 0) || isUploading || sendMessageMutation.isPending} onClick={handleSend} className="size-8 rounded-md bg-primary text-primary-foreground hover:bg-primary-hover shrink-0 shadow-none transition-transform active:scale-95 disabled:opacity-50" aria-label="Send message"><Send className="size-3.5" /></Button></TooltipTrigger>
            <TooltipContent side="top">Send (Enter)</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <ChatResourcePickerDialog open={isResourcePickerOpen} onOpenChange={setIsResourcePickerOpen} spaceId={conversation.spaceId ?? undefined} onSelect={(item) => { const refText = `[${item.title}](${item.href})`; setContent((current) => (current.trim() ? `${current} ${refText}` : refText)); }} />
    </div>
  );
}
