'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Database,
  Eye,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet';
import { Skeleton } from '@/shared/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { cn } from '@/shared/lib/utils';
import {
  ACCEPTED_FILE_TYPES,
  formatBytes,
  getFileCategoryMeta,
} from '../../context/source.port';
import { useFileUpload } from '../../context/upload';
import {
  useAiDocumentContent,
  useAiDocuments,
  useAiKnowledgeQuota,
  useDeleteAiDocument,
  useDemoteAiDocument,
  usePromoteAiDocument,
} from '../../engine/queries';

export interface KnowledgeDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId?: string | null;
}

export function KnowledgeDrawer({
  open,
  onOpenChange,
  spaceId = null,
}: KnowledgeDrawerProps) {
  const [search, setSearch] = useState('');
  const [previewTarget, setPreviewTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    data: uploadedDocs = [],
    isLoading,
    refetch: refetchDocs,
  } = useAiDocuments(spaceId, open);
  const { data: quotaSummary, refetch: refetchQuota } = useAiKnowledgeQuota(
    spaceId,
    open,
  );
  const previewQuery = useAiDocumentContent(
    previewTarget?.id ?? null,
    spaceId,
  );
  const deleteDocMutation = useDeleteAiDocument(spaceId);
  const promoteKbMutation = usePromoteAiDocument(spaceId);
  const demoteKbMutation = useDemoteAiDocument(spaceId);
  const { uploadingFiles, isUploading, uploadFiles } = useFileUpload(spaceId);

  const knowledgeDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return uploadedDocs.filter((doc) => {
      if (doc.kind === 'image') return false;
      if (!q) return true;
      return (
        (doc.title || '').toLowerCase().includes(q) ||
        (doc.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [uploadedDocs, search]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setPreviewTarget(null);
      setConfirmDeleteId(null);
    }
    onOpenChange(nextOpen);
  };

  const handleUpload = async (files: File[]) => {
    if (!files.length) return;
    const entries = await uploadFiles(files, spaceId, { promoteToKb: true });
    if (entries.length > 0) {
      void refetchDocs();
      void refetchQuota();
    }
  };

  const refreshQuotaOnSettled = {
    onSuccess: () => {
      void refetchQuota();
    },
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        className="w-[calc(100vw-2rem)] sm:max-w-md p-0 gap-0 flex flex-col"
      >
        <SheetHeader className="px-5 py-4 pr-12 border-b border-border shrink-0 space-y-0.5">
          <SheetTitle className="text-15 font-semibold text-foreground">
            Knowledge
          </SheetTitle>
          <SheetDescription className="text-12 text-muted-foreground">
            Files indexed for AI across this space.
          </SheetDescription>
        </SheetHeader>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_FILE_TYPES}
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (fileInputRef.current) fileInputRef.current.value = '';
            void handleUpload(files);
          }}
        />

        {quotaSummary && !previewTarget && (
          <div className="mx-4 mt-3 rounded-md border border-border bg-muted/25 px-3 py-2.5 space-y-2 shrink-0">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-11 text-muted-foreground">
                <span className="font-medium text-foreground">File Storage</span>
                <span>
                  {formatBytes(quotaSummary.storageUsedBytes) || '0 B'} /{' '}
                  {formatBytes(quotaSummary.storageMaxBytes) || '500 MB'}
                </span>
              </div>
              <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{
                    width: `${Math.min(100, quotaSummary.storageUsagePercent)}%`,
                  }}
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-11 text-muted-foreground">
                <span className="font-medium text-foreground">Knowledge</span>
                <span>
                  {quotaSummary.kbDocsUsed}/{quotaSummary.kbDocsMax} docs
                </span>
              </div>
              <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-ai transition-all"
                  style={{
                    width: `${Math.min(100, quotaSummary.kbUsagePercent)}%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {!previewTarget && (
          <div className="px-4 pt-3 pb-2 flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 border border-border rounded-md px-2.5 h-8 flex-1 bg-background focus-within:border-primary transition-colors">
              <Search className="size-3.5 text-muted-foreground shrink-0" />
              <Input
                aria-label="Search knowledge documents"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search knowledge…"
                className="h-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 w-full text-12 outline-none"
              />
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 gap-1.5 px-2.5 text-12 shrink-0 cursor-pointer shadow-none"
            >
              {isUploading ? (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <Upload className="size-3.5" />
              )}
              <span>
                {isUploading
                  ? uploadingFiles[0]?.stage === 'processing'
                    ? 'Indexing…'
                    : `${uploadingFiles[0]?.progress ?? 0}%`
                  : 'Upload'}
              </span>
            </Button>
          </div>
        )}

        {previewTarget ? (
          <div className="flex-1 flex flex-col min-h-0 p-4 space-y-2.5 overflow-hidden">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <span className="text-13 font-semibold truncate">
                {previewTarget.title}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setPreviewTarget(null)}
                className="h-7 text-12 shrink-0 cursor-pointer"
              >
                Back to list
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto rounded-md border border-border bg-muted/30 p-3 text-12 whitespace-pre-wrap leading-relaxed">
              {previewQuery.isLoading ? (
                <div className="space-y-2 py-1">
                  <Skeleton className="h-3.5 w-3/4 rounded-sm" />
                  <Skeleton className="h-3.5 w-full rounded-sm" />
                  <Skeleton className="h-3.5 w-5/6 rounded-sm" />
                  <Skeleton className="h-3.5 w-2/3 rounded-sm" />
                </div>
              ) : previewQuery.isError ? (
                'Unable to load preview content for this document.'
              ) : (
                previewQuery.data?.text || 'No readable text content extracted.'
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
            {isLoading ? (
              <div className="space-y-1.5 py-2 px-1">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-2.5 px-2 py-2 rounded-md">
                    <Skeleton className="size-4 rounded-sm shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-3/4 rounded-sm" />
                      <Skeleton className="h-3 w-1/3 rounded-sm opacity-70" />
                    </div>
                  </div>
                ))}
              </div>
            ) : knowledgeDocs.length === 0 ? (
              <WorkspaceEmptyState
                variant="document"
                title="No knowledge documents"
                description="Upload files to automatically index them into this space for AI."
                isCompact
              />
            ) : (
              knowledgeDocs.map((doc) => {
                const isKbIndexed = doc.kb_indexed === true;
                const docName = doc.title || 'Untitled Document';
                const meta = getFileCategoryMeta({
                  id: doc.id,
                  fileId: doc.file_id,
                  name: docName,
                  size: doc.size,
                  enabled: true,
                  sourceType: 'upload',
                });
                const IconComp = meta.icon;
                const isConfirming = confirmDeleteId === doc.id;
                const isTogglingKb =
                  (promoteKbMutation.isPending &&
                    promoteKbMutation.variables === doc.id) ||
                  (demoteKbMutation.isPending &&
                    demoteKbMutation.variables === doc.id);

                return (
                  <div
                    key={doc.id}
                    className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-muted/60 transition-colors"
                  >
                    <IconComp
                      className={cn('size-4 shrink-0', meta.iconClassName)}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-12 font-medium text-foreground truncate">
                          {docName}
                        </p>
                        {isKbIndexed && (
                          <span className="shrink-0 rounded px-1.5 py-0.5 text-10 font-medium leading-none bg-ai/10 text-ai">
                            Indexed
                          </span>
                        )}
                      </div>
                      <p className="text-11 text-muted-foreground">
                        {meta.typeLabel}
                        {meta.sizeText ? ` • ${meta.sizeText}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isConfirming ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={deleteDocMutation.isPending}
                            onClick={() =>
                              deleteDocMutation.mutate(doc.id, {
                                onSuccess: () => {
                                  void refetchQuota();
                                },
                                onSettled: () => setConfirmDeleteId(null),
                              })
                            }
                            className="h-6 px-2 text-11 cursor-pointer"
                          >
                            Delete
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={deleteDocMutation.isPending}
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-6 px-2 text-11 cursor-pointer"
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                disabled={isTogglingKb}
                                onClick={() =>
                                  isKbIndexed
                                    ? demoteKbMutation.mutate(
                                        doc.id,
                                        refreshQuotaOnSettled,
                                      )
                                    : promoteKbMutation.mutate(
                                        doc.id,
                                        refreshQuotaOnSettled,
                                      )
                                }
                                className={cn(
                                  'size-auto p-1.5 rounded hover:bg-muted cursor-pointer',
                                  isKbIndexed
                                    ? 'text-ai'
                                    : 'text-muted-foreground hover:text-foreground',
                                )}
                                aria-label={
                                  isKbIndexed
                                    ? `Remove ${docName} from Knowledge`
                                    : `Add ${docName} to Knowledge`
                                }
                              >
                                {isTogglingKb ? (
                                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                                ) : (
                                  <Database className="size-3.5" />
                                )}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top" sideOffset={4}>
                              {isKbIndexed
                                ? 'Remove from Knowledge (keep file)'
                                : 'Add to Knowledge'}
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() =>
                                  setPreviewTarget({ id: doc.id, title: docName })
                                }
                                className="size-auto p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                                aria-label={`Preview ${docName}`}
                              >
                                <Eye className="size-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top" sideOffset={4}>
                              Preview extracted text
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                disabled={deleteDocMutation.isPending}
                                onClick={() => setConfirmDeleteId(doc.id)}
                                className="size-auto p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive cursor-pointer"
                                aria-label={`Delete ${docName}`}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top" sideOffset={4}>
                              Delete document
                            </TooltipContent>
                          </Tooltip>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
