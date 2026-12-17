'use client';

/**
 * FigureModal.tsx
 *
 * Minimal figure insertion dialog aligned with Flux DESIGN.md + Synced Page Figures:
 * - Project image picker, folder-targeted upload, drag-and-drop, clipboard paste, and path input
 * - Width presets/custom input, Center toggle, Caption, and Label
 * - "Experiments" tab for live PGFPlots (.tex) and Vector SVG (.svg) curve synchronization
 */

import React, { useState, useRef, useMemo, useCallback } from 'react';
import { Upload, Check, FileImage, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { useExplorerFiles } from '@/features/editor/subsystems/explorer';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { useAuthorizedImageSrc } from '@/features/editor/core/hooks/useAuthorizedImageSrc';
import type { EditorFileNode } from '@/features/editor/domain/types/file-node.types';
import { IMAGE_EXTENSIONS, usePageStore } from '@/features/editor/core';
import { FigureDisplaySettings } from './FigureDisplaySettings';
import { FigureExperimentsTab } from './FigureExperimentsTab';

type FigureModalTab = 'assets' | 'experiments';

function FigureThumb({ url, alt }: { url?: string | null; alt: string }) {
  const src = useAuthorizedImageSrc(url);
  if (!src) {
    return <FileImage className="size-6 text-muted-foreground" />;
  }
  return <img src={src} alt={alt} className="w-full h-full object-contain" />;
}

function resolveRelativePath(
  item: EditorFileNode,
  folderMap: Map<string, EditorFileNode>,
): string {
  if (typeof item.path === 'string' && item.path.trim()) {
    return item.path.trim().replace(/^\/+/, '');
  }
  const parts: string[] = [item.filename];
  let parentId = item.parentId;
  const visited = new Set<string>([item.id]);
  while (parentId && !visited.has(parentId)) {
    visited.add(parentId);
    const parent = folderMap.get(parentId);
    if (!parent) break;
    parts.unshift(parent.filename);
    parentId = parent.parentId;
  }
  return parts.join('/');
}

export interface FigureModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentPageId: string | null;
  spaceId?: string | null;
  onInsert: (latexCode: string) => void;
}

export function FigureModal({
  open,
  onOpenChange,
  parentPageId,
  spaceId,
  onInsert,
}: FigureModalProps) {
  const [activeTab, setActiveTab] = useState<FigureModalTab>('assets');

  const canonicalPageId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, { pageId: parentPageId, spaceId }).rootPageId ||
      parentPageId ||
      '',
  );
  const canonicalSpaceId = usePageStore((s) => {
    const scope = resolveEditorScopeFromState(s, { pageId: parentPageId, spaceId });
    return scope.spaceId || (scope.rootPageId ? scope.routeSpaceParam : '');
  });

  const { items: files, isLoading, uploadFile } = useExplorerFiles(
    canonicalPageId || null,
    undefined,
    canonicalSpaceId || undefined,
    { enabled: open },
  );

  const folders = useMemo(
    () => (files ? files.filter((f) => f.isFolder) : []),
    [files],
  );

  const folderMap = useMemo(() => {
    const map = new Map<string, EditorFileNode>();
    for (const folder of folders) {
      map.set(folder.id, folder);
    }
    return map;
  }, [folders]);

  const images = useMemo(() => {
    if (!files) return [];
    return files.filter((f) => {
      if (f.isFolder) return false;
      const ext = f.filename.split('.').pop()?.toLowerCase() ?? '';
      return (
        IMAGE_EXTENSIONS.has(ext) ||
        Boolean(f.mimeType && f.mimeType.startsWith('image/'))
      );
    });
  }, [files]);

  const [folderId, setFolderId] = useState<string>('');
  const [selectedFilename, setSelectedFilename] = useState<string | null>(null);
  const [caption, setCaption] = useState<string>('');
  const [label, setLabel] = useState<string | null>(null);
  const [width, setWidth] = useState<string>('0.8\\linewidth');
  const [placement] = useState<string>('htbp');
  const [centering, setCentering] = useState<boolean>(true);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setSelectedFilename(null);
      setLabel(null);
    }
  }

  const defaultImagePath = useMemo(
    () => (open && images.length > 0 ? resolveRelativePath(images[0], folderMap) : ''),
    [open, images, folderMap],
  );
  const defaultLabel = useMemo(() => {
    if (!defaultImagePath) return '';
    const baseName = defaultImagePath.split('/').pop() || defaultImagePath;
    const stem = baseName
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    return stem ? `fig:${stem}` : '';
  }, [defaultImagePath]);

  const effectiveFilename = selectedFilename !== null ? selectedFilename : defaultImagePath;
  const effectiveLabel = label !== null ? label : defaultLabel;
  const imagePath = effectiveFilename.trim();
  const hasValidPath = Boolean(imagePath);

  const handleSelect = useCallback((relativePath: string) => {
    setSelectedFilename(relativePath);
    const baseName = relativePath.split('/').pop() || relativePath;
    const stem = baseName
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    if (stem) {
      setLabel(`fig:${stem}`);
    }
  }, []);

  const latex = useMemo(() => {
    if (!imagePath) return '';

    const resolvedWidth = width.trim() || '0.8\\linewidth';
    const trimmedCaption = caption.trim();
    const trimmedLabel = effectiveLabel.trim();
    let code = `\\begin{figure}[${placement || 'htbp'}]\n`;
    if (centering) {
      code += `  \\centering\n`;
    }
    code += `  \\includegraphics[width=${resolvedWidth}]{${imagePath}}\n`;
    if (trimmedCaption) {
      code += `  \\caption{${trimmedCaption}}\n`;
      if (trimmedLabel) {
        code += `  \\label{${trimmedLabel}}\n`;
      }
    }
    code += `\\end{figure}\n`;
    return code;
  }, [imagePath, placement, centering, width, caption, effectiveLabel]);

  const handleInsert = useCallback(() => {
    if (!imagePath || !latex) return;
    onInsert(latex);
    onOpenChange(false);
  }, [imagePath, latex, onInsert, onOpenChange]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleUploadFiles = useCallback(
    async (fileList: File[]) => {
      const validImages = fileList.filter((f) => {
        const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
        return IMAGE_EXTENSIONS.has(ext) || f.type.startsWith('image/');
      });
      if (validImages.length === 0) {
        toast.error(
          'Only image and vector graphic files (.png, .jpg, .pdf, .svg, .eps) are supported',
        );
        return;
      }
      if (!canonicalPageId) return;

      const targetParentId = folderId || null;
      const targetFolder = targetParentId ? folderMap.get(targetParentId) : undefined;
      const prefix = targetFolder ? resolveRelativePath(targetFolder, folderMap) : '';

      for (const file of validImages) {
        try {
          await uploadFile.mutateAsync({
            file,
            pageId: canonicalPageId,
            projectId: canonicalSpaceId || undefined,
            parentId: targetParentId,
            silent: true,
          });
        } catch (_err) {
          // Upload failure toast is already surfaced by uploadFile
          return;
        }
      }
      const selectedPath = prefix
        ? `${prefix}/${validImages[0].name}`
        : validImages[0].name;
      handleSelect(selectedPath);
    },
    [canonicalPageId, canonicalSpaceId, folderId, folderMap, uploadFile, handleSelect],
  );

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files;
    if (!picked || picked.length === 0) return;
    try {
      await handleUploadFiles(Array.from(picked));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const dropped = Array.from(e.dataTransfer.files || []);
      if (dropped.length > 0) {
        await handleUploadFiles(dropped);
      }
    },
    [handleUploadFiles],
  );

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent) => {
      if (activeTab !== 'assets') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const pasted: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const file = items[i].getAsFile();
          if (file) pasted.push(file);
        }
      }
      if (pasted.length > 0) {
        await handleUploadFiles(pasted);
      }
    },
    [activeTab, handleUploadFiles],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onPaste={handlePaste}
        className="w-[calc(100vw-1.5rem)] sm:max-w-2xl max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-border bg-background shrink-0 space-y-0">
          <div className="flex items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
                Insert figure
              </DialogTitle>
              <DialogDescription className="sr-only">
                Select an uploaded figure asset or synchronize an experiment learning curve.
              </DialogDescription>
            </div>
            <Tabs
              value={activeTab}
              onValueChange={(v) => {
                if (v === 'assets' || v === 'experiments') setActiveTab(v);
              }}
              className="shrink-0"
            >
              <TabsList aria-label="Insert figure source" className="h-7 p-0.5 rounded-md">
                <TabsTrigger
                  value="assets"
                  className="h-6 px-2.5 text-12 rounded-sm shadow-none cursor-pointer"
                >
                  Assets
                </TabsTrigger>
                <TabsTrigger
                  value="experiments"
                  className="h-6 px-2.5 text-12 rounded-sm shadow-none cursor-pointer"
                >
                  Experiments
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </DialogHeader>

        {activeTab === 'experiments' ? (
          <FigureExperimentsTab
            pageId={canonicalPageId || null}
            spaceId={canonicalSpaceId || spaceId || null}
            onCancel={() => onOpenChange(false)}
            onDirectInsert={(snippet) => {
              onInsert(snippet);
              onOpenChange(false);
            }}
          />
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.eps"
                aria-label="Upload figure image"
                className="hidden"
                onChange={handleFilePicked}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  if (
                    !(e.relatedTarget instanceof Node) ||
                    !e.currentTarget.contains(e.relatedTarget)
                  ) {
                    setIsDragging(false);
                  }
                }}
                onDrop={handleDrop}
                className={cn(
                  'space-y-2.5 rounded-md transition-colors',
                  isDragging && 'ring-2 ring-primary ring-offset-2 bg-primary/5 p-1',
                )}
              >
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {folders.length > 0 && (
                    <Select
                      value={folderId || '__root__'}
                      onValueChange={(val) => setFolderId(val === '__root__' ? '' : val)}
                    >
                      <SelectTrigger
                        aria-label="Target folder for upload"
                        className="h-7 w-auto min-w-[96px] text-12 bg-background border-border"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="shadow-overlay">
                        <SelectItem value="__root__" className="text-12">
                          /
                        </SelectItem>
                        {folders.map((folder) => (
                          <SelectItem key={folder.id} value={folder.id} className="text-12">
                            /{resolveRelativePath(folder, folderMap)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadFile.isPending}
                    className="gap-1.5 h-7 text-xs cursor-pointer rounded-md border-border bg-background hover:bg-muted text-foreground"
                  >
                    {uploadFile.isPending ? (
                      <Loader2 className="size-3 animate-spin text-muted-foreground motion-reduce:animate-none" />
                    ) : (
                      <Upload className="size-3" />
                    )}
                    <span>Upload</span>
                  </Button>
                </div>

                {isLoading ? (
                  <div className="h-28 rounded-md border border-border bg-muted/20 flex items-center justify-center">
                    <Loader2 className="size-5 animate-spin text-muted-foreground motion-reduce:animate-none" />
                  </div>
                ) : images.length === 0 ? (
                  <Button variant="ghost"
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Upload image"
                    className={cn(
                      'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-4', 'w-full h-28 rounded-md border border-dashed bg-muted/20 flex flex-col items-center justify-center gap-1.5 text-center p-4 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      isDragging ? 'border-primary bg-primary/10' : 'border-border',
                    )}
                  >
                    <FileImage
                      className={cn(
                        'size-7',
                        isDragging ? 'text-foreground' : 'text-muted-foreground/50',
                      )}
                    />
                    <p className="text-xs font-medium text-foreground">
                      {isDragging ? 'Drop image here' : 'No images yet'}
                    </p>
                    <p className="text-11 text-muted-foreground">
                      Drop, paste, or click to upload
                    </p>
                  </Button>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto p-1.5 border border-border rounded-md bg-muted/10">
                    {images.map((img) => {
                      const path = resolveRelativePath(img, folderMap);
                      const isSelected = effectiveFilename === path;
                      return (
                        <div
                          key={img.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleSelect(path)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelect(path);
                            }
                          }}
                          className={cn(
                            'group relative rounded-md border p-1.5 flex flex-col items-center gap-1.5 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring',
                            isSelected
                              ? 'bg-primary/10 border-primary'
                              : 'bg-background border-border hover:bg-muted/40',
                          )}
                        >
                          <div className="w-full h-16 rounded-sm bg-muted flex items-center justify-center overflow-hidden">
                            <FigureThumb url={img.url} alt={img.filename} />
                          </div>
                          <span
                            title={path}
                            className="w-full truncate text-11 text-center font-mono font-medium text-foreground"
                          >
                            {img.filename}
                          </span>

                          {isSelected && (
                            <div className="absolute top-1 right-1 size-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                              <Check className="size-2.5" strokeWidth={3} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="figure-image-path"
                    className="text-11 font-medium text-muted-foreground w-14 shrink-0"
                  >
                    Path
                  </label>
                  <Input
                    id="figure-image-path"
                    value={effectiveFilename}
                    onChange={(e) => setSelectedFilename(e.target.value)}
                    placeholder="figures/plot.png"
                    className="h-8 text-xs font-mono rounded-md border-border bg-background flex-1"
                  />
                </div>
              </div>

              <FigureDisplaySettings
                width={width}
                onWidthChange={setWidth}
                centering={centering}
                onCenteringChange={setCentering}
                caption={caption}
                onCaptionChange={setCaption}
                effectiveLabel={effectiveLabel}
                onLabelChange={setLabel}
              />
            </div>

            <DialogFooter className="px-5 py-3 border-t border-border bg-background flex items-center justify-end gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-8 px-3 text-12 cursor-pointer shadow-none"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={handleInsert}
                disabled={!hasValidPath}
                className="h-8 px-3 text-12 font-medium bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer shadow-none"
              >
                Insert figure
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
