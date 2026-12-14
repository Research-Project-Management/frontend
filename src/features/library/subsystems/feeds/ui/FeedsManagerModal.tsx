'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { RefreshCw, Plus, Rss, Trash2, Loader2, ExternalLink, Check, BookPlus, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { safeHttpUrl } from '@/features/library/core/view-models/library.view-model';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { FeedStackIllustration } from '@/features/library/ui/primitives/LibraryIllustrations';
import {
  useFetchFeed,
  useIngestMutation,
  useSubscribeFeedMutation,
  useUnsubscribeFeedMutation,
  subscribeFeedAutoTitle,
  saveFeedEntry,
} from '@/features/library/subsystems/feeds/core/feeds.coordinator';
import { useCreateLibraryItemMutation } from '@/features/library/core/coordinator/item-action.coordinator';
import {
  normalizeFetchedFeedEntries,
  type ParsedFeedEntry,
  type FeedFetchApiResponse,
} from '@/features/library/subsystems/feeds/core/feeds.view-model';
import {
  addFeedSchema,
  applyServerErrorToForm,
  type AddFeedFormValues,
  type Collection,
} from '@/features/library/types/core.types';
import { cn } from '@/shared/lib/utils';
import { useFeedsStore, isFeedEntryInLibrary } from '@/features/library/subsystems/feeds/core/feeds.store';
import type { SavedFeedSubscription } from '@/features/library/types/ingestion.types';

export type { SavedFeedSubscription };

interface FeedsManagerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string;
  collections?: Collection[];
  defaultCollectionId?: string | null;
  canEdit?: boolean;
}

export default function FeedsManagerModal({
  open,
  onOpenChange,
  spaceId,
  collections = [],
  defaultCollectionId = null,
  canEdit = true,
}: FeedsManagerModalProps) {
  const { mutateAsync: fetchAcademicFeed } = useFetchFeed();
  const { mutateAsync: createItem } = useCreateLibraryItemMutation(spaceId);
  const { mutateAsync: ingestItem } = useIngestMutation(spaceId);
  const { mutateAsync: subscribeFeedMutation } = useSubscribeFeedMutation(spaceId);
  const { mutateAsync: unsubscribeFeedMutation } = useUnsubscribeFeedMutation(spaceId);
  const feeds = useFeedsStore((s) => s.feeds);
  const activeFeedId = useFeedsStore((s) => s.activeFeedId);
  const loadFeeds = useFeedsStore((s) => s.loadFeeds);
  const hydrateReadEntries = useFeedsStore((s) => s.hydrateReadEntries);
  const hydrateSavedEntries = useFeedsStore((s) => s.hydrateSavedEntries);
  const setActiveFeedId = useFeedsStore((s) => s.setActiveFeedId);
  const markEntryAsRead = useFeedsStore((s) => s.markEntryAsRead);
  const savedEntryIds = useFeedsStore((s) => s.savedEntryIds);
  const savingEntryIds = useFeedsStore((s) => s.savingEntryIds);
  const markEntrySaved = useFeedsStore((s) => s.markEntrySaved);
  const setEntrySaving = useFeedsStore((s) => s.setEntrySaving);

  const [isAddingFeed, setIsAddingFeed] = useState(false);
  const [isSubmittingNewFeed, setIsSubmittingNewFeed] = useState(false);
  const [targetCollectionId, setTargetCollectionId] = useState<string>(
    defaultCollectionId || '',
  );
  const [prevDefaultCollectionId, setPrevDefaultCollectionId] = useState(defaultCollectionId);
  if (prevDefaultCollectionId !== defaultCollectionId) {
    setPrevDefaultCollectionId(defaultCollectionId);
    setTargetCollectionId(defaultCollectionId || '');
  }
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (!open) {
      setIsAddingFeed(false);
    }
  }

  const inlineFeedForm = useForm<AddFeedFormValues>({
    resolver: zodResolver(addFeedSchema),
    defaultValues: {
      url: '',
      name: '',
      retentionDays: 30,
      cleanupReadAfter: 7,
      cleanupUnreadAfter: 30,
    },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const {
    register: registerInlineFeed,
    handleSubmit: handleSubmitInlineFeed,
    reset: resetInlineFeedForm,
    setError: setInlineFeedError,
    formState: { errors: inlineFeedErrors },
  } = inlineFeedForm;

  const [entries, setEntries] = useState<ParsedFeedEntry[]>([]);
  const [feedTitle, setFeedTitle] = useState<string>('');
  const [isLoadingEntries, setIsLoadingEntries] = useState(false);
  const loadEntriesSeqRef = useRef(0);

  useEffect(() => {
    if (open) {
      void loadFeeds({ spaceId });
    } else {
      loadEntriesSeqRef.current += 1;
      resetInlineFeedForm({
        url: '',
        name: '',
        retentionDays: 30,
        cleanupReadAfter: 7,
        cleanupUnreadAfter: 30,
      });
    }
  }, [open, loadFeeds, resetInlineFeedForm, spaceId]);

  const activeFeed = feeds.find((f) => f.id === activeFeedId) || feeds[0];

  const loadFeedEntries = useCallback((feed: SavedFeedSubscription | undefined, forceRefresh = false) => {
    const seq = ++loadEntriesSeqRef.current;
    if (!feed?.url) {
      Promise.resolve().then(() => {
        if (seq !== loadEntriesSeqRef.current) return;
        setEntries([]);
        setIsLoadingEntries(false);
      }).catch(() => undefined);
      return;
    }
    Promise.resolve().then(async () => {
      if (seq !== loadEntriesSeqRef.current) return;
      setIsLoadingEntries(true);
      try {
        const res: FeedFetchApiResponse = await fetchAcademicFeed({ url: feed.url, forceRefresh });
        if (seq !== loadEntriesSeqRef.current) return;
        const payload = res?.data ?? res;
        if (payload && Array.isArray(payload.entries)) {
          setFeedTitle(payload.feedTitle || feed.name);
          const normalized = normalizeFetchedFeedEntries(payload.entries);
          setEntries(normalized);
          const readIds = normalized.filter((e) => e.isRead === true).map((e) => e.id);
          if (readIds.length > 0) {
            hydrateReadEntries(readIds);
          }
          const savedIds = normalized
            .filter((e) => e.isSaved === true || Boolean(e.savedItemId))
            .map((e) => e.id);
          if (savedIds.length > 0) {
            hydrateSavedEntries(savedIds);
          }
        } else {
          setEntries([]);
        }
      } catch (err: unknown) {
        if (seq !== loadEntriesSeqRef.current) return;
        setEntries([]);
        toast.error('Failed to load feed articles', {
          description: err instanceof Error ? err.message : 'Please try refreshing the feed.',
        });
      } finally {
        if (seq === loadEntriesSeqRef.current) {
          setIsLoadingEntries(false);
        }
      }
    }).catch(() => undefined);
  }, [fetchAcademicFeed, hydrateReadEntries, hydrateSavedEntries]);

  useEffect(() => {
    if (open && activeFeed) {
      loadFeedEntries(activeFeed);
    }
  }, [open, activeFeed, loadFeedEntries]);

  const onValidInlineAddFeed = async (data: AddFeedFormValues) => {
    if (!canEdit || isSubmittingNewFeed) return;
    setIsSubmittingNewFeed(true);
    try {
      const newFeed = await subscribeFeedAutoTitle({
        data,
        fetchAcademicFeed,
        subscribeFeed: subscribeFeedMutation,
      });
      resetInlineFeedForm({
        url: '',
        name: '',
        retentionDays: 30,
        cleanupReadAfter: 7,
        cleanupUnreadAfter: 30,
      });
      setIsAddingFeed(false);
      toast.success(`Subscribed to "${newFeed.name}"`);
    } catch (err: unknown) {
      applyServerErrorToForm(err, setInlineFeedError, {
        allowedFields: ['url', 'name'] as const,
        fallbackField: 'url',
        fallbackMessage: 'Failed to subscribe to feed',
      });
      toast.error('Failed to subscribe to feed');
    } finally {
      setIsSubmittingNewFeed(false);
    }
  };

  const handleRemoveFeed = async (id: string) => {
    try {
      await unsubscribeFeedMutation(id);
      if (activeFeedId === id) {
        const remaining = feeds.filter((f) => f.id !== id);
        setActiveFeedId(remaining[0]?.id || null);
      }
    } catch {
      toast.error('Failed to remove feed');
    }
  };

  const handleSaveEntryToLibrary = async (entry: ParsedFeedEntry) => {
    await saveFeedEntry({
      entry,
      spaceId,
      targetCollectionId: targetCollectionId || undefined,
      createItem,
      ingestItem,
      collections,
      markEntryAsRead,
      setEntrySaving,
      markEntrySaved,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-5xl h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden bg-background border border-border rounded-md shadow-raised-200">
        {/* Header */}
        <DialogHeader className="px-4 py-3 pr-12 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2 shrink-0 m-0">
          <div className="flex items-center min-w-0">
            <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
              Journal &amp; Preprint RSS Feeds
            </DialogTitle>
            <DialogDescription className="sr-only">
              Subscribe to academic journals and preprint repositories.
            </DialogDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canEdit && collections.length > 0 && (
              <div className="flex items-center gap-1.5 text-11">
                <span className="text-muted-foreground hidden sm:inline">
                  Save to:
                </span>
                <Select
                  value={targetCollectionId || '__root__'}
                  onValueChange={(val) =>
                    setTargetCollectionId(val === '__root__' ? '' : val)
                  }
                >
                  <SelectTrigger
                    aria-label="Target collection for saved feed articles"
                    className="h-7 px-2 min-w-[140px] max-w-[200px] rounded-md border border-border bg-background text-11 text-foreground shadow-none"
                  >
                    <SelectValue placeholder="My Library (Root)" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="__root__" className="text-11">
                      My Library (Root)
                    </SelectItem>
                    {collections.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-11">
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => activeFeed && loadFeedEntries(activeFeed, true)}
              disabled={isLoadingEntries || !activeFeed}
              className="h-7 px-2.5 text-11 gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={cn('size-3', isLoadingEntries && 'animate-spin')}
              />
              <span>Refresh</span>
            </Button>
          </div>
        </DialogHeader>

        {/* Body: Left Feed Subscriptions + Right Feed Articles */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-border overflow-hidden">
          {/* Left Pane: Subscribed Feeds */}
          <div className="w-full max-h-[32dvh] md:max-h-none md:w-64 shrink-0 flex flex-col bg-muted/20 p-2.5 gap-2 overflow-y-auto">
            <div className="flex items-center justify-between px-1">
              <span className="text-12 font-medium text-foreground">
                Subscribed Feeds ({feeds.length})
              </span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setIsAddingFeed((v) => !v)}
                  className="h-6 px-1.5 rounded text-11 font-medium text-primary hover:bg-primary/10 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="size-3" />
                  <span>New Feed</span>
                </button>
              )}
            </div>

            {canEdit && isAddingFeed && (
              <form
                onSubmit={handleSubmitInlineFeed(onValidInlineAddFeed)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setIsAddingFeed(false);
                    resetInlineFeedForm();
                  }
                }}
                className="p-2 rounded-md border border-border bg-background flex flex-col gap-1.5 text-xs"
              >
                <Input
                  type="url"
                  autoFocus
                  aria-label="RSS or Atom Feed URL"
                  aria-invalid={Boolean(inlineFeedErrors.url)}
                  aria-describedby={
                    inlineFeedErrors.url ? 'inline-feed-url-error' : undefined
                  }
                  placeholder="https://rss.arxiv.org/rss/cs.LG"
                  {...registerInlineFeed('url')}
                  className="h-7 px-2 rounded border border-border bg-background text-11 text-foreground shadow-none"
                />
                {inlineFeedErrors.url && (
                  <p
                    id="inline-feed-url-error"
                    role="alert"
                    className="text-10 text-destructive font-medium"
                  >
                    {inlineFeedErrors.url.message}
                  </p>
                )}
                <Input
                  type="text"
                  aria-label="Feed title (optional)"
                  placeholder="Feed title (optional)"
                  {...registerInlineFeed('name')}
                  className="h-7 px-2 rounded border border-border bg-background text-11 text-foreground shadow-none"
                />
                <div className="flex items-center justify-end gap-1 pt-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isSubmittingNewFeed}
                    onClick={() => {
                      setIsAddingFeed(false);
                      resetInlineFeedForm();
                    }}
                    className="h-7 px-2.5 text-12 cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSubmittingNewFeed}
                    className="h-7 px-3 text-12 cursor-pointer"
                  >
                    {isSubmittingNewFeed ? 'Adding...' : 'Add Feed'}
                  </Button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-1">
              {feeds.map((f) => {
                const isActive = f.id === activeFeed?.id;
                return (
                  <div
                    key={f.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveFeedId(f.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveFeedId(f.id);
                      }
                    }}
                    className={cn(
                      'group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      isActive
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-foreground hover:bg-muted',
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Rss className="size-3.5 shrink-0" />
                      <span className="truncate">{f.name}</span>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleRemoveFeed(f.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 size-6 sm:size-5 flex items-center justify-center rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive cursor-pointer transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                        aria-label={`Remove feed ${f.name}`}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Pane: Feed Entries */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-background">
            {!activeFeed ? (
              <WorkspaceEmptyState
                illustration={FeedStackIllustration}
                title="No feed selected"
                description="Select a feed from the list or subscribe to a new feed."
                isCompact
              />
            ) : isLoadingEntries ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
                <span className="text-12">Fetching latest articles from feed...</span>
              </div>
            ) : entries.length === 0 ? (
              <WorkspaceEmptyState
                illustration={FeedStackIllustration}
                title="No articles found"
                description="Check the RSS/Atom URL or click Refresh to try loading the feed again."
                isCompact
              />
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-border">
                {(() => {
                  const savingEntryIdSet = new Set(savingEntryIds);
                  return entries.map((entry) => {
                  const isSaving = savingEntryIdSet.has(entry.id);
                  const isSaved = isFeedEntryInLibrary(entry, savedEntryIds);

                  return (
                    <div
                      key={entry.id}
                      className="p-3.5 hover:bg-muted/30 transition-colors flex flex-col gap-1.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h4 className="text-13 font-semibold text-foreground leading-snug">
                            {entry.title}
                          </h4>
                          {entry.authors.length > 0 && (
                            <p className="text-11 text-muted-foreground truncate mt-0.5">
                              {entry.authors.join(', ')}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {entry.url && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                const safe = safeHttpUrl(entry.url);
                                if (safe) {
                                  markEntryAsRead(entry.id, spaceId);
                                  window.open(safe, '_blank', 'noopener,noreferrer');
                                }
                              }}
                              className="h-7 px-2 text-11 gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <ExternalLink className="size-3" />
                              <span className="hidden sm:inline">Source</span>
                            </Button>
                          )}

                          {canEdit && (
                            <Button
                              type="button"
                              variant={isSaved ? 'outline' : 'default'}
                              size="sm"
                              disabled={isSaving || isSaved}
                              onClick={() => handleSaveEntryToLibrary(entry)}
                              className="h-7 px-2.5 text-11 gap-1.5 cursor-pointer"
                            >
                              {isSaving ? (
                                <>
                                  <Loader2 className="size-3 animate-spin" />
                                  <span>Saving...</span>
                                </>
                              ) : isSaved ? (
                                <>
                                  <Check className="size-3 text-foreground" />
                                  <span>Saved</span>
                                </>
                              ) : (
                                <>
                                  <BookPlus className="size-3" />
                                  <span>Save to Library</span>
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      </div>

                      {entry.abstract && (
                        <p className="text-11 text-muted-foreground line-clamp-2 leading-relaxed">
                          {entry.abstract}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-11 text-muted-foreground">
                        {(entry.publicationTitle || feedTitle) && (
                          <span className="font-normal text-muted-foreground">
                            {entry.publicationTitle || feedTitle}
                          </span>
                        )}
                        {entry.year && <span>{entry.year}</span>}
                        {entry.doi && <span>DOI: {entry.doi}</span>}
                        {entry.arxivId && <span>arXiv:{entry.arxivId}</span>}
                        {entry.pdfUrl && (
                          <span className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                            <FileText className="size-3 text-muted-foreground" /> PDF available
                          </span>
                        )}
                      </div>
                    </div>
                  );
                  });
                })()}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
