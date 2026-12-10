'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Database,
  Eye,
  ListFilter,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import {
  ACCEPTED_FILE_TYPES,
  formatBytes,
  getFileCategoryMeta,
  type SourceEntry,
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

export interface UploadedTabProps {
  spaceId?: string | null;
  pending: ReadonlyMap<string, SourceEntry>;
  selectedIds?: ReadonlySet<string>;
  onToggle: (entry: SourceEntry) => void;
  onQuickAttach: (entry: SourceEntry) => void;
  onUploadedEntries: (entries: SourceEntry[]) => void;
}

type UploadedFileFilter = 'all' | 'document' | 'image' | 'data';

const UPLOADED_FILTER_OPTIONS: ReadonlyArray<{
  value: UploadedFileFilter;
  label: string;
}> = [
  { value: 'all', label: 'All files' },
  { value: 'document', label: 'Documents' },
  { value: 'image', label: 'Images' },
  { value: 'data', label: 'Data & Code' },
];

export function UploadedTab({
  spaceId = null,
  pending,
  selectedIds,
  onToggle,
  onQuickAttach,
  onUploadedEntries,
}: UploadedTabProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<UploadedFileFilter>('all');
  const [previewTarget, setPreviewTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    data: uploadedDocs = [],
    isLoading: uploadedLoading,
    refetch: refetchUploaded,
  } = useAiDocuments(spaceId, true);

  const previewQuery = useAiDocumentContent(
    previewTarget?.id ?? null,
    spaceId,
  );
  const { data: quotaSummary, refetch: refetchQuota } = useAiKnowledgeQuota(
    spaceId,
    true,
  );
  const deleteDocMutation = useDeleteAiDocument(spaceId);
  const promoteKbMutation = usePromoteAiDocument(spaceId);
  const demoteKbMutation = useDemoteAiDocument(spaceId);
  const { uploadingFiles, isUploading, uploadFiles } = useFileUpload(spaceId);

  const filteredUploaded = useMemo(() => {
    const q = search.trim().toLowerCase();
    return uploadedDocs.filter((d) => {
      if (typeFilter !== 'all') {
        const meta = getFileCategoryMeta(d.title || '');
        const label = meta.typeLabel.toLowerCase();
        if (typeFilter === 'image' && label !== 'img') return false;
        if (
          typeFilter === 'document' &&
          !['pdf', 'doc', 'md', 'txt', 'tex'].includes(label)
        ) {
          return false;
        }
        if (
          typeFilter === 'data' &&
          !['csv', 'xls', 'json', 'code'].includes(label)
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        (d.title || '').toLowerCase().includes(q) ||
        (d.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [uploadedDocs, search, typeFilter]);

  const handleUploadFromTab = async (files: File[]) => {
    if (!files.length) return;
    const entries = await uploadFiles(files, spaceId);
    if (entries.length > 0) {
      onUploadedEntries(entries);
      void refetchUploaded();
      void refetchQuota();
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILE_TYPES}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (fileInputRef.current) fileInputRef.current.value = '';
          void handleUploadFromTab(files);
        }}
      />
      <div className="px-5 pt-1 pb-2 flex items-center gap-2">
        <div className="flex items-center gap-1.5 border border-border rounded-md px-2.5 h-8 flex-1 bg-background focus-within:border-primary transition-colors">
          <Search className="size-3.5 text-muted-foreground shrink-0" />
          <input
            aria-label="Search uploaded files"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search uploaded files…"
            className="w-full bg-transparent text-12 outline-none"
          />
        </div>

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  aria-label="Filter uploaded files"
                  className={cn(
                    'size-8 shrink-0 rounded-md shadow-none cursor-pointer',
                    typeFilter !== 'all'
                      ? 'border-primary/40 text-primary bg-primary/5'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <ListFilter className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6} className="text-11">
              Filter by type
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-40">
            {UPLOADED_FILTER_OPTIONS.map((opt) => (
              <DropdownMenuItem
                key={opt.value}
                className="text-12 cursor-pointer flex items-center justify-between"
                onSelect={() => setTypeFilter(opt.value)}
              >
                <span>{opt.label}</span>
                {typeFilter === opt.value && <Check className="size-3.5 text-primary" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={isUploading}
              aria-label="Upload file"
              onClick={() => fileInputRef.current?.click()}
              className="size-8 shrink-0 rounded-md shadow-none cursor-pointer text-muted-foreground hover:text-foreground"
            >
              {isUploading ? (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <Upload className="size-3.5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6} className="text-11">
            {isUploading
              ? uploadingFiles[0]?.stage === 'processing'
                ? 'Indexing…'
                : `Uploading ${uploadingFiles[0]?.progress ?? 0}%`
              : 'Upload file'}
          </TooltipContent>
        </Tooltip>
      </div>

      {quotaSummary && !previewTarget && (
        <div className="mx-5 mb-2 rounded-md border border-border bg-muted/25 px-3 py-2 space-y-1.5">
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
              <span className="font-medium text-foreground">
                Knowledge Base Vectors
              </span>
              <span>
                {quotaSummary.kbDocsUsed}/{quotaSummary.kbDocsMax} docs •{' '}
                {quotaSummary.kbChunksUsed}/{quotaSummary.kbChunksMax} chunks
              </span>
            </div>
            <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-[#8250DF] transition-all"
                style={{
                  width: `${Math.min(100, quotaSummary.kbUsagePercent)}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {previewTarget ? (
        <div className="flex-1 flex flex-col min-h-0 p-3 space-y-2 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-13 font-semibold truncate">
              {previewTarget.title}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPreviewTarget(null)}
              className="h-7 text-12 shrink-0"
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
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {uploadedLoading ? (
            <div className="space-y-1.5 py-1">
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
          ) : filteredUploaded.length === 0 ? (
            <WorkspaceEmptyState
              variant="document"
              title="No uploaded documents"
              description="Upload PDFs, Word docs, spreadsheets, or code files to index into this space."
              isCompact
            />
          ) : (
            filteredUploaded.map((doc) => {
              const isKbIndexed = doc.kb_indexed === true;
              const isImage = doc.kind === 'image';
              const entry: SourceEntry = {
                id: doc.id,
                fileId: doc.file_id,
                name: doc.title || 'Untitled Document',
                size: doc.size,
                enabled: true,
                sourceType: isImage ? 'image' : 'upload',
                indexed: isKbIndexed,
                ephemeral: !isKbIndexed,
              };
              const meta = getFileCategoryMeta(entry);
              const IconComp = meta.icon;
              const isChecked =
                pending.has(entry.id) || Boolean(selectedIds?.has(entry.id));
              const isConfirming = confirmDeleteId === doc.id;
              const isTogglingKb =
                (promoteKbMutation.isPending &&
                  promoteKbMutation.variables === doc.id) ||
                (demoteKbMutation.isPending &&
                  demoteKbMutation.variables === doc.id);
              return (
                <div
                  key={doc.id}
                  onClick={() => onToggle(entry)}
                  onDoubleClick={() => onQuickAttach(entry)}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2 rounded-md border cursor-pointer transition-colors',
                    isChecked
                      ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 border-transparent'
                      : 'border-transparent hover:bg-muted/60',
                  )}
                >
                  <Checkbox
                    checked={isChecked}
                    className="pointer-events-none"
                    aria-label={`Select ${entry.name}`}
                  />
                  <IconComp
                    className={cn('size-4 shrink-0', meta.iconClassName)}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-12 font-medium text-foreground truncate">
                        {entry.name}
                      </p>
                      {!isImage && (
                        <span
                          className={cn(
                            'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium leading-none',
                            isKbIndexed
                              ? 'bg-[#8250DF]/10 text-[#8250DF]'
                              : 'bg-muted text-muted-foreground',
                          )}
                        >
                          {isKbIndexed ? 'In KB' : 'Session RAM'}
                        </span>
                      )}
                    </div>
                    <p className="text-11 text-muted-foreground">
                      {meta.typeLabel}
                      {meta.sizeText ? ` • ${meta.sizeText}` : ''}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isConfirming ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={deleteDocMutation.isPending}
                          onClick={() =>
                            deleteDocMutation.mutate(doc.id, {
                              onSettled: () => setConfirmDeleteId(null),
                            })
                          }
                          className="h-6 px-2 text-11"
                        >
                          Delete
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={deleteDocMutation.isPending}
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-6 px-2 text-11"
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <>
                        {!isImage && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                disabled={isTogglingKb}
                                onClick={() =>
                                  isKbIndexed
                                    ? demoteKbMutation.mutate(doc.id)
                                    : promoteKbMutation.mutate(doc.id)
                                }
                                className={cn(
                                  'p-1.5 rounded hover:bg-muted cursor-pointer',
                                  isKbIndexed
                                    ? 'text-[#8250DF]'
                                    : 'text-muted-foreground hover:text-foreground',
                                )}
                                aria-label={
                                  isKbIndexed
                                    ? `Remove ${entry.name} from Knowledge Base`
                                    : `Add ${entry.name} to Knowledge Base`
                                }
                              >
                                {isTogglingKb ? (
                                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                                ) : (
                                  <Database className="size-3.5" />
                                )}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" sideOffset={4}>
                              {isKbIndexed
                                ? 'Remove from Knowledge Base (keep file)'
                                : 'Add to Knowledge Base (index vectors)'}
                            </TooltipContent>
                          </Tooltip>
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewTarget({ id: doc.id, title: entry.name })
                              }
                              className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                              aria-label={`Preview ${entry.name}`}
                            >
                              <Eye className="size-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="top" sideOffset={4}>
                            Preview extracted text
                          </TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              disabled={deleteDocMutation.isPending}
                              onClick={() => setConfirmDeleteId(doc.id)}
                              className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive cursor-pointer"
                              aria-label={`Delete ${entry.name}`}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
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
    </div>
  );
}
