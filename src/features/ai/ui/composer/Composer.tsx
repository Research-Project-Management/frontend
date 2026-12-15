'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Database,
  FileUp,
  Loader2,
  Plus,
  Square,
  Upload,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import {
  ACCEPTED_FILE_TYPES,
  type ContextTab,
  type SourceEntry,
  type UploadingFile,
} from '../../context/source.port';
import type { QuotedPassageData } from '../../engine/shell';
import { aiNotify } from '../../engine/notify';
import { useAiCommandsQuery } from '../../engine/queries';
import type { AutonomyLevel } from '../../types/context';
import { AgentOptionsSelector } from './AgentOptionsSelector';
import { AttachmentBar } from './AttachmentBar';
import { ModelSelector } from './ModelSelector';
import {
  MAX_READER_SCOPE_DOCS,
  ReaderScopePopover,
} from './ReaderScopePopover';
import { SlashMenu } from './SlashMenu';
import { WebSearchPopover } from './WebSearchPopover';

export { MAX_READER_SCOPE_DOCS };

export interface ComposerProps {
  variant?: 'workspace' | 'companion' | 'inline';
  placeholder?: string;
  className?: string;
  showDisclaimer?: boolean;
  initialValue?: string;
  draftRevision?: number;

  sources?: readonly SourceEntry[];
  uploadingFiles?: readonly UploadingFile[];
  isUploading?: boolean;
  onUploadFiles?: (files: File[]) => Promise<unknown> | void;
  onRemoveSource?: (id: string) => void;
  onToggleSource?: (id: string) => void;
  onOpenPicker?: (tab: ContextTab) => void;

  webSearchEnabled?: boolean;
  webSearchSites?: readonly string[];
  onWebSearchChange?: (enabled: boolean) => void;
  onWebSearchSitesChange?: (sites: string[]) => void;

  planMode?: boolean;
  onPlanModeChange?: (enabled: boolean) => void;
  autonomyLevel?: AutonomyLevel | null;
  onAutonomyLevelChange?: (level: AutonomyLevel) => void;
  presetId?: string | null;
  onPresetIdChange?: (presetId: string | null) => void;

  isReaderContext?: boolean;
  readerPaper?: { id: string; title: string } | null;
  openReaderPapers?: ReadonlyArray<{ id: string; title: string }>;
  selectedReaderPaperIds?: readonly string[];
  onSelectedReaderPaperIdsChange?: (ids: string[]) => void;
  activeTabDriftPaper?: { id: string; title: string } | null;
  onAddDriftPaperToChat?: () => void;
  onNewChatForDriftPaper?: () => void;

  quotedPassage?: QuotedPassageData | null;
  onClearQuotedPassage?: () => void;

  isStreaming?: boolean;
  disabled?: boolean;
  onSend: (text: string) => void | Promise<void>;
  onStop?: () => void;
}

export function Composer({
  variant = 'workspace',
  placeholder = 'Ask about your project, library papers, or drafts…',
  className,
  showDisclaimer = false,
  initialValue = '',
  draftRevision = 0,

  sources = [],
  uploadingFiles = [],
  isUploading = false,
  onUploadFiles,
  onRemoveSource,
  onToggleSource,
  onOpenPicker,

  webSearchEnabled = false,
  webSearchSites = [],
  onWebSearchChange,
  onWebSearchSitesChange,

  planMode = false,
  onPlanModeChange,
  autonomyLevel = 'balanced',
  onAutonomyLevelChange,
  presetId = null,
  onPresetIdChange,

  isReaderContext = false,
  readerPaper = null,
  openReaderPapers = [],
  selectedReaderPaperIds = [],
  onSelectedReaderPaperIdsChange,
  activeTabDriftPaper = null,
  onAddDriftPaperToChat,
  onNewChatForDriftPaper,

  quotedPassage = null,
  onClearQuotedPassage,

  isStreaming = false,
  disabled = false,
  onSend,
  onStop,
}: ComposerProps) {
  const compact = variant !== 'workspace';
  const { data: liveCommands } = useAiCommandsQuery();
  const [text, setText] = useState(initialValue);
  const [isDragging, setIsDragging] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);

  useEffect(() => {
    if (initialValue) {
      setText(initialValue);
      textareaRef.current?.focus();
    }
  }, [initialValue, draftRevision]);

  useEffect(() => {
    if (quotedPassage) {
      textareaRef.current?.focus();
    }
  }, [quotedPassage]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, compact ? 140 : 220)}px`;
  }, [text, compact]);

  const uploadingActive = isUploading || uploadingFiles.length > 0;
  const canSend =
    Boolean(text.trim() || quotedPassage || sources.length > 0) &&
    !isStreaming &&
    !disabled &&
    !uploadingActive;

  const notifyIfUploading = () => {
    const isProcessing = uploadingFiles.some((f) => f.stage === 'processing');
    aiNotify.uploadsPending(isProcessing);
  };

  const handleSubmit = () => {
    if (uploadingActive) {
      notifyIfUploading();
      return;
    }
    if (!canSend) return;

    const value = text.trim();
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    void onSend(value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (files.length > 0) {
      void onUploadFiles?.(files);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onUploadFiles || isStreaming || disabled) return;
    const pastedFiles = Array.from(e.clipboardData?.files || []);
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void onUploadFiles(pastedFiles);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounter.current = 0;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      void onUploadFiles?.(files);
    }
  };

  const toolButtonClass = cn(
    'relative flex items-center justify-center rounded-md transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
    compact
      ? 'size-7 before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden'
      : 'size-8 before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden',
    (isStreaming || disabled) && 'opacity-40 cursor-not-allowed',
  );

  const extraEnabledCount = sources.filter(
    (s) => s.enabled && !selectedReaderPaperIds.includes(s.id),
  ).length;
  const atDocLimit = selectedReaderPaperIds.length + extraEnabledCount >= MAX_READER_SCOPE_DOCS;

  return (
    <div
      className={cn(
        variant === 'workspace'
          ? 'w-full max-w-3xl mx-auto relative'
          : 'w-full shrink-0 select-none',
        className,
      )}
    >
      {activeTabDriftPaper && (
        <div className="flex items-center justify-between gap-2 mb-1.5 px-2.5 py-1 rounded-md border border-border/70 bg-muted/35 text-11">
          <span className="truncate text-muted-foreground min-w-0">
            Viewing:{' '}
            <span className="font-medium text-foreground">
              {activeTabDriftPaper.title}
            </span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {onAddDriftPaperToChat && (
              <button
                type="button"
                onClick={onAddDriftPaperToChat}
                disabled={atDocLimit}
                className="px-2 py-0.5 rounded-sm border border-border bg-background hover:bg-muted text-11 font-medium text-foreground disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                Add to chat
              </button>
            )}
            {onNewChatForDriftPaper && (
              <button
                type="button"
                onClick={onNewChatForDriftPaper}
                className="px-2 py-0.5 rounded-sm text-11 font-medium text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
              >
                New chat
              </button>
            )}
          </div>
        </div>
      )}

      <div
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={cn(
          'relative flex flex-col rounded-lg border border-border bg-background transition-colors focus-within:border-ai/50 focus-within:ring-1 focus-within:ring-ai/15',
          compact ? 'px-3 py-2.5' : 'p-3 sm:p-3.5',
          isDragging && 'border-ai/70 ring-2 ring-ai/20 bg-muted/30',
        )}
      >
        {isDragging && (
          <div className="absolute inset-0 z-30 rounded-lg bg-background/95 backdrop-blur-xs border-2 border-dashed border-ai flex flex-col items-center justify-center gap-1.5 pointer-events-none">
            <FileUp className="size-5 text-muted-foreground animate-pulse motion-reduce:animate-none" />
            <p className="text-12 font-medium text-foreground">
              Drop files to attach to chat
            </p>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_FILE_TYPES}
          className="hidden"
          onChange={handleFileInput}
        />

        {/* Top bar: Reader scope + Attachment chips */}
        {(isReaderContext || sources.length > 0 || uploadingFiles.length > 0) && (
          <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
            {isReaderContext && onSelectedReaderPaperIdsChange && (
              <ReaderScopePopover
                readerPaper={readerPaper}
                openReaderPapers={openReaderPapers}
                selectedIds={selectedReaderPaperIds}
                extraEnabledCount={extraEnabledCount}
                onSelectedIdsChange={onSelectedReaderPaperIdsChange}
                onOpenPicker={onOpenPicker}
              />
            )}

            {onRemoveSource && (
              <AttachmentBar
                sources={sources}
                uploadingFiles={uploadingFiles}
                onRemoveSource={onRemoveSource}
                onToggleSource={onToggleSource}
                compact={compact}
              />
            )}
          </div>
        )}

        {/* Quoted Passage Chip */}
        {quotedPassage && (
          <div className="flex items-start justify-between gap-2 mb-2 px-2.5 py-1.5 rounded-md bg-muted/40 text-11">
            <div className="flex flex-col min-w-0 flex-1 border-l-2 border-ai/50 pl-2">
              {(quotedPassage.label || quotedPassage.pageNumber) && (
                <span className="text-11 text-muted-foreground font-medium truncate">
                  {quotedPassage.label
                    ? `${quotedPassage.label}${quotedPassage.pageNumber ? ` · p. ${quotedPassage.pageNumber}` : ''}`
                    : `p. ${quotedPassage.pageNumber}`}
                </span>
              )}
              <p className="text-11 text-foreground/90 line-clamp-2 italic leading-snug mt-0.5 select-text">
                &ldquo;{quotedPassage.text}&rdquo;
              </p>
            </div>
            {onClearQuotedPassage && (
              <button
                type="button"
                onClick={onClearQuotedPassage}
                className="size-5 shrink-0 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                aria-label="Remove quoted passage"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
        )}

        {/* Prompt Textarea */}
        <SlashMenu
          query={text}
          commands={liveCommands && liveCommands.length > 0 ? liveCommands : undefined}
          onSelect={(cmd) => {
            setText(`/${cmd.name} `);
            textareaRef.current?.focus();
          }}
        />
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          disabled={disabled}
          placeholder={placeholder}
          rows={compact ? 1 : 2}
          className={cn(
            'w-full resize-none bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none leading-relaxed',
            compact ? 'min-h-[32px] max-h-[140px] px-0.5 py-1' : 'min-h-[52px] max-h-[220px] px-1 py-1',
          )}
        />

        {/* Bottom Action Toolbar */}
        <div className="flex items-center justify-between gap-2 pt-1.5">
          <div className="flex items-center gap-1">
            {(onUploadFiles || onOpenPicker) && (
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        disabled={disabled}
                        className={cn(
                          toolButtonClass,
                          'text-foreground hover:bg-muted data-[state=open]:bg-ai/10 data-[state=open]:text-ai',
                        )}
                        aria-label="Attach sources"
                      >
                        <Plus className="size-4 shrink-0" aria-hidden="true" />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={4}>
                    Attach sources
                  </TooltipContent>
                </Tooltip>

                <DropdownMenuContent
                  align="start"
                  side="top"
                  sideOffset={8}
                  className="w-56 p-1 rounded-lg shadow-overlay border border-border bg-popover text-foreground select-none space-y-0.5"
                >
                  {onUploadFiles && (
                    <DropdownMenuItem
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-13 font-normal cursor-pointer hover:bg-muted focus:bg-muted text-foreground"
                    >
                      <Upload className="size-4 text-foreground shrink-0" aria-hidden="true" />
                      <span>Upload file</span>
                    </DropdownMenuItem>
                  )}

                  {onOpenPicker && (
                    <>
                      <DropdownMenuItem
                        onClick={() => onOpenPicker('library')}
                        className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-13 font-normal cursor-pointer hover:bg-muted focus:bg-muted text-foreground"
                      >
                        <BookOpen className="size-4 text-foreground shrink-0" aria-hidden="true" />
                        <span>Attach from Library</span>
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onClick={() => onOpenPicker('uploaded')}
                        className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-13 font-normal cursor-pointer hover:bg-muted focus:bg-muted text-foreground"
                      >
                        <Database className="size-4 text-foreground shrink-0" aria-hidden="true" />
                        <span>Browse uploaded files</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {onWebSearchChange && (
              <WebSearchPopover
                enabled={webSearchEnabled}
                sites={webSearchSites}
                disabled={disabled}
                buttonClass={toolButtonClass}
                onEnabledChange={onWebSearchChange}
                onSitesChange={onWebSearchSitesChange}
              />
            )}

            <ModelSelector compact={compact} disabled={disabled} />

            <AgentOptionsSelector
              compact={compact}
              disabled={disabled}
              planMode={planMode}
              onPlanModeChange={onPlanModeChange}
              autonomyLevel={autonomyLevel}
              onAutonomyLevelChange={onAutonomyLevelChange}
              presetId={presetId}
              onPresetIdChange={onPresetIdChange}
            />
          </div>

          {/* Right tools: Send/Stop */}
          <div className="flex items-center gap-1.5">
            {isStreaming ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onStop?.()}
                    className={cn(
                      'relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex items-center justify-center rounded-md bg-ai text-ai-foreground hover:bg-ai-hover transition-colors active:scale-95 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai',
                      compact ? 'size-7' : 'size-8',
                    )}
                    aria-label="Stop generating"
                  >
                    <Square className="size-3 fill-current" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={4}>
                  Stop generating
                </TooltipContent>
              </Tooltip>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={!canSend}
                    className={cn(
                      'relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex items-center justify-center rounded-md p-0 transition-colors select-none outline-none focus-visible:ring-1 focus-visible:ring-ai',
                      compact ? 'size-7' : 'size-8',
                      uploadingActive
                        ? 'bg-muted text-muted-foreground cursor-not-allowed opacity-60'
                        : !canSend
                          ? 'bg-muted text-muted-foreground cursor-not-allowed opacity-40'
                          : 'bg-ai text-ai-foreground hover:bg-ai-hover active:scale-95 cursor-pointer',
                    )}
                    aria-label={
                      uploadingActive
                        ? uploadingFiles.some((f) => f.stage === 'processing')
                          ? 'Indexing files…'
                          : 'Uploading files…'
                        : 'Send message'
                    }
                  >
                    {uploadingActive ? (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-muted-foreground" />
                    ) : (
                      <ArrowUp className="size-3.5 shrink-0 stroke-[2.5] translate-y-[1px]" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={4}>
                  {uploadingActive
                    ? uploadingFiles.some((f) => f.stage === 'processing')
                      ? 'Wait for file indexing to finish'
                      : 'Wait for file upload to finish'
                    : 'Send message'}
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {showDisclaimer && (
        <p className="text-11 text-muted-foreground text-center mt-1.5 select-none">
          Flux AI can make mistakes. Verify citations and key claims.
        </p>
      )}
    </div>
  );
}
