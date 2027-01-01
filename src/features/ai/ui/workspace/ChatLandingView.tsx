'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useState, useSyncExternalStore } from 'react';
import { CornerDownRight } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type {
  ContextTab,
  SourceEntry,
  UploadingFile,
} from '../../context/source.port';
import { Composer } from '../composer/Composer';
import { ContextPicker } from '../context/ContextPicker';
import { CompanionHero } from '../parts/CompanionHero';
import {
  PERSONAL_SUGGESTIONS,
  WORKSPACE_SUGGESTIONS,
} from './chat-page.constants';

export interface ChatLandingViewProps {
  isSidebarOpen: boolean;
  workspaceSpaceId: string | null;
  effectiveSpaceId: string | null;
  promptToFill: string;
  draftRevision: number;
  sources: readonly SourceEntry[];
  uploadingFiles: readonly UploadingFile[];
  isUploading: boolean;
  onUploadFiles: (files: File[]) => Promise<unknown> | void;
  onRemoveSource: (id: string) => void;
  onToggleSource: (id: string) => void;
  pickerTab: ContextTab | null;
  onOpenPicker: (tab: ContextTab | null) => void;
  selectedIds: Set<string>;
  onSelectSources: (entries: SourceEntry[]) => void;
  webSearchEnabled: boolean;
  webSearchSites: readonly string[];
  onWebSearchChange: (enabled: boolean) => void;
  onWebSearchSitesChange: (sites: string[]) => void;
  isStreaming: boolean;
  onSend: (text: string) => void | Promise<void>;
  onStop: () => void;
}

export function ChatLandingView({
  isSidebarOpen,
  workspaceSpaceId,
  effectiveSpaceId,
  promptToFill,
  draftRevision,
  sources,
  uploadingFiles,
  isUploading,
  onUploadFiles,
  onRemoveSource,
  onToggleSource,
  pickerTab,
  onOpenPicker,
  selectedIds,
  onSelectSources,
  webSearchEnabled,
  webSearchSites,
  onWebSearchChange,
  onWebSearchSitesChange,
  isStreaming,
  onSend,
  onStop,
}: ChatLandingViewProps) {
  const [isComposerFocused, setIsComposerFocused] = useState(false);
  const isHydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  // workspaceSpaceId comes from a client-persisted store. The server cannot
  // know it, so choosing suggestions during the first render would produce a
  // different text tree and trigger a hydration replacement.
  const suggestions = isHydrated && workspaceSpaceId
    ? WORKSPACE_SUGGESTIONS
    : PERSONAL_SUGGESTIONS;

  return (
    <>
      <div
        className={cn(
          'h-full flex flex-col items-center overflow-y-auto px-4',
          !isSidebarOpen ? 'pt-12 lg:pt-0' : '',
        )}
      >
        <div className="w-full max-w-2xl flex-1 flex flex-col items-center justify-center py-8">
          <div className="flex flex-col items-center gap-3 mb-7">
            <CompanionHero size="welcome" active={isComposerFocused} />
            <h1 className="text-24 font-semibold tracking-tight text-foreground text-center">
              What can I do for you?
            </h1>
          </div>

          <div
            className="w-full"
            onFocusCapture={() => setIsComposerFocused(true)}
            onBlurCapture={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setIsComposerFocused(false);
              }
            }}
          >
            <Composer
              variant="workspace"
              placeholder="Ask about your project, library papers, or drafts…"
              initialValue={promptToFill}
              draftRevision={draftRevision}
              sources={sources}
              uploadingFiles={uploadingFiles}
              isUploading={isUploading}
              onUploadFiles={onUploadFiles}
              onRemoveSource={onRemoveSource}
              onToggleSource={onToggleSource}
              onOpenPicker={onOpenPicker}
              webSearchEnabled={webSearchEnabled}
              webSearchSites={webSearchSites}
              onWebSearchChange={onWebSearchChange}
              onWebSearchSitesChange={onWebSearchSitesChange}
              isStreaming={isStreaming}
              onSend={onSend}
              onStop={onStop}
              className="max-w-2xl"
            />
          </div>

          <div className="w-full mt-7">
            <p className="px-4 text-11 font-medium text-muted-foreground mb-2 select-none">
              Suggestions
            </p>
            <div className="flex flex-col">
              {suggestions.map((item, idx, list) => (
                <Button variant="ghost"
                  key={item.id}
                  type="button"
                  onClick={() => void onSend(item.text)}
                  className={cn(
                    'h-auto justify-start font-normal whitespace-normal has-[>svg]:px-4 group w-full flex items-start gap-3 px-4 py-2.5 rounded-md text-left text-13 leading-5 text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    idx !== list.length - 1 &&
                      'border-b border-border/40 rounded-b-none hover:rounded-b-md',
                  )}
                >
                  <CornerDownRight
                    className="size-3.5 text-muted-foreground group-hover:text-foreground shrink-0 mt-[3px] transition-colors"
                    aria-hidden="true"
                  />
                  <span className="leading-5">{item.text}</span>
                </Button>
              ))}
            </div>
          </div>
        </div>

        <p className="shrink-0 py-4 text-11 text-muted-foreground text-center select-none">
          Flux AI can make mistakes. Verify citations and key claims.
        </p>
      </div>

      <ContextPicker
        open={Boolean(pickerTab)}
        onOpenChange={(open) => !open && onOpenPicker(null)}
        initialTab={pickerTab ?? 'library'}
        spaceId={effectiveSpaceId}
        selectedIds={selectedIds}
        onSelect={onSelectSources}
      />
    </>
  );
}
