'use client';

import React, { useMemo, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import {
  ACCEPTED_FILE_TYPES,
  useAiDocuments,
  useDeleteAiDocument,
  useFileUpload,
  type DocumentItem,
} from '@/features/ai';
import { useProjects } from '@/features/projects/shell/hooks/use-project';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { AiKnowledgeUploadModal } from './AiKnowledgeUploadModal';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { getErrorMessage } from '@/shared/lib/utils';

function formatDocSize(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function buildDocSubtitle(doc: DocumentItem): string {
  const parts: string[] = [];
  const sizeLabel = formatDocSize(doc.size);
  if (sizeLabel) parts.push(sizeLabel);
  if (doc.chunk_count > 0) {
    parts.push(`${doc.chunk_count} chunk${doc.chunk_count === 1 ? '' : 's'}`);
  }
  if (doc.kb_indexed) {
    parts.push('Indexed');
  } else if (doc.status) {
    parts.push(doc.status);
  }
  return parts.join(' · ') || 'Document';
}

export function AiKnowledgeTab() {
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('personal');
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const { projects = [] } = useProjects();
  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );

  const effectiveSpaceId =
    selectedSpaceId === 'personal' ? null : selectedSpaceId;
  const selectedProject = useMemo(
    () => activeProjects.find((p) => p.id === selectedSpaceId) ?? null,
    [activeProjects, selectedSpaceId],
  );
  const scopeLabel = selectedProject ? selectedProject.name : 'Personal';

  const {
    data: documents = [],
    isLoading,
    refetch,
  } = useAiDocuments(effectiveSpaceId, true);
  const deleteDocMutation = useDeleteAiDocument(effectiveSpaceId);
  const { uploadFiles, isUploading } = useFileUpload(effectiveSpaceId);

  const sortedDocuments = useMemo(
    () => [...documents].sort((a, b) => a.title.localeCompare(b.title)),
    [documents],
  );

  const handleFilesSelected = async (files: File[]) => {
    const uploaded = await uploadFiles(files, effectiveSpaceId, {
      promoteToKb: true,
    });
    if (uploaded.length > 0) {
      toast.success(
        uploaded.length === 1
          ? `Uploaded "${uploaded[0].name}"`
          : `Uploaded ${uploaded.length} files`,
        { id: 'ai-knowledge-upload' },
      );
      void refetch();
      setIsUploadOpen(false);
    }
  };

  const handleDelete = async (doc: DocumentItem) => {
    try {
      await deleteDocMutation.mutateAsync(doc.id);
      toast.success(`Removed "${doc.title}"`, { id: 'ai-knowledge-delete' });
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Failed to remove file', {
        id: 'ai-knowledge-delete',
      });
    }
  };

  const isBusy = isUploading || deleteDocMutation.isPending;

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 min-h-full flex flex-col">
      <div className="flex-1 flex flex-col space-y-4">
        <div className="pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-14 font-semibold text-foreground tracking-tight">
              Knowledge
            </h3>
            <p className="text-12 text-muted-foreground mt-1">
              Upload and manage documents used as background knowledge for the assistant in {scopeLabel}.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Select value={selectedSpaceId} onValueChange={setSelectedSpaceId}>
              <SelectTrigger
                aria-label="Select knowledge space"
                className="h-8 w-40 text-12 rounded-md bg-background"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="personal" className="text-12">
                  Personal
                </SelectItem>
                {activeProjects.map((proj) => (
                  <SelectItem key={proj.id} value={proj.id} className="text-12">
                    {proj.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={() => setIsUploadOpen(true)}
              className="h-8 text-12 rounded-md"
            >
              Upload file
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="py-8 text-center text-12 text-muted-foreground">
            Loading knowledge files…
          </div>
        ) : sortedDocuments.length === 0 ? (
          <div className="flex-1 flex items-center justify-center pb-12">
            <WorkspaceEmptyState
              variant="ai"
              title="No knowledge files"
              description="Upload PDFs, papers, or notes so the assistant can reference them when answering questions."
              isCompact
            />
          </div>
        ) : (
          <div className="divide-y divide-border">
            {sortedDocuments.map((doc) => (
              <div
                key={doc.id}
                className="py-3.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-13 font-medium text-foreground truncate">
                    {doc.title}
                  </p>
                  <p className="text-12 text-muted-foreground mt-0.5 truncate">
                    {buildDocSubtitle(doc)}
                  </p>
                </div>

                <div className="flex items-center shrink-0">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        disabled={isBusy}
                        aria-label={`Actions for ${doc.title}`}
                        className="p-0 size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem
                        className="text-12 cursor-pointer text-destructive focus:text-destructive"
                        onSelect={() => void handleDelete(doc)}
                      >
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AiKnowledgeUploadModal
        open={isUploadOpen}
        onOpenChange={setIsUploadOpen}
        accept={ACCEPTED_FILE_TYPES}
        isUploading={isUploading}
        onFilesSelected={handleFilesSelected}
        targetSlot={
          <div className="flex items-center justify-end gap-2.5">
            <span className="text-11 font-medium text-foreground shrink-0">
              Target:
            </span>
            <Select value={selectedSpaceId} onValueChange={setSelectedSpaceId}>
              <SelectTrigger
                aria-label="Target knowledge space"
                className="h-8 text-12 w-40 shadow-none"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="personal" className="text-12">
                  Personal
                </SelectItem>
                {activeProjects.map((proj) => (
                  <SelectItem key={proj.id} value={proj.id} className="text-12">
                    {proj.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />
    </div>
  );
}
