'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  FileText,
  Calendar,
  User,
  Maximize2,
  Save,
  Loader2,
  FileCode2,
  FileSpreadsheet,
  Table2,
  History,
  Folder,
  HardDrive,
  Clock,
  Star,
  Tag,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Textarea } from '@/shared/components/ui/textarea';
import { Skeleton } from '@/shared/components/ui/skeleton';
import {
  getFileType,
  getFileIcon,
  getFileColor,
  isScientificTextFile,
  formatMimeType,
  formatDetailedSize,
  formatFileLocation,
  formatDetailedDate,
} from '../../utils/storage.util';
import {
  resolveFileUrl,
  downloadFileAuthorized,
  fetchAuthorized,
} from '@/shared/lib/file-client';
import { usePreview } from '../../hooks/use-preview';
import { useStorageUIStore, usePreviewStore } from '../../store/storage-ui.store';

export default function Preview() {
  const item = usePreviewStore((s) => s.selectedItem);
  const setSelectedItem = usePreviewStore((s) => s.setSelectedItem);
  const openScientificViewer = useStorageUIStore((s) => s.openScientificViewer);
  const openVersionModal = useStorageUIStore((s) => s.openVersionModal);
  const [imageError, setImageError] = useState(false);
  const [imageObjectUrl, setImageObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    setImageError(false);
    setImageObjectUrl(null);
    if (!item?.url || item.isFolder) return;
    const type = getFileType(item);
    if (type !== 'image') return;

    let active = true;
    let createdBlobUrl: string | null = null;
    fetchAuthorized(item.url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdBlobUrl = URL.createObjectURL(blob);
        setImageObjectUrl(createdBlobUrl);
      })
      .catch(() => {
        if (active) setImageError(true);
      });

    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [item]);

  const {
    previewDataUrl,
    loading: pdfLoading,
    description,
    setDescription,
    isSaved,
    isSavingDescription,
    handleSaveDescription,
  } = usePreview(item);

  if (!item) return null;

  const fileType = getFileType(item);
  const isImage = fileType === 'image';
  const isPdf =
    item.filename.toLowerCase().endsWith('.pdf') ||
    item.mimeType === 'application/pdf';
  const ext = item.filename.split('.').pop()?.toLowerCase() || '';
  const isScientificText = isScientificTextFile(item.filename);
  const resolvedUrl = resolveFileUrl(item.url);
  const color = getFileColor(fileType);

  const handleDownload = async () => {
    if (!resolvedUrl) return;
    try {
      await downloadFileAuthorized(resolvedUrl, item.filename);
    } catch (_err) {
      // Download failure toast is handled upstream by file-client
    }
  };

  const handleExpandInNewTab = async () => {
    const targetUrl = resolvedUrl || item.url;
    if (!targetUrl) return;
    try {
      const res = await fetchAuthorized(targetUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch {
      window.open(targetUrl, '_blank');
    }
  };

  const fileDetails = [
    {
      icon: <Tag className="size-3.5 text-muted-foreground/70 shrink-0" />,
      label: 'Type',
      value: formatMimeType(item),
    },
    {
      icon: <HardDrive className="size-3.5 text-muted-foreground/70 shrink-0" />,
      label: 'Size',
      value: formatDetailedSize(item.size),
    },
    {
      icon: <Folder className="size-3.5 text-muted-foreground/70 shrink-0" />,
      label: 'Location',
      value: formatFileLocation(item, item.project?.name),
    },
    {
      icon: <User className="size-3.5 text-muted-foreground/70 shrink-0" />,
      label: 'Owner',
      value: item.author?.name || 'Researcher',
    },
    {
      icon: <Calendar className="size-3.5 text-muted-foreground/70 shrink-0" />,
      label: 'Created',
      value: formatDetailedDate(item.createdAt),
    },
    {
      icon: <Clock className="size-3.5 text-muted-foreground/70 shrink-0" />,
      label: 'Modified',
      value: formatDetailedDate(item.updatedAt),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end xl:static xl:z-auto xl:bg-transparent xl:backdrop-blur-none"
      onClick={() => setSelectedItem(null)}
    >
      <div
        className="w-full max-w-[100vw] sm:w-[380px] xl:w-[320px] shrink-0 h-[100dvh] xl:h-full border-l border-border bg-background flex flex-col overflow-hidden animate-in slide-in-from-right duration-200 ease-out shadow-raised-200 xl:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ─── Header ──────────────────────────────────────────────────── */}
        <div className="flex items-start gap-3 px-4 py-3.5 border-b border-border bg-muted/20">
          <span className="mt-0.5 shrink-0 [&>svg]:size-5" style={{ color }}>
            {getFileIcon(fileType, 4)}
          </span>

          <div className="flex-1 min-w-0">
            <p
              className="text-sm font-semibold text-foreground leading-snug break-words line-clamp-2 pr-1"
              title={item.filename}
            >
              {item.filename}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-xs text-muted-foreground/70 truncate">
                {formatMimeType(item)}
              </span>
              {item.starred && (
                <Star className="size-3 fill-warning text-warning shrink-0" />
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedItem(null)}
            aria-label="Close preview"
            className="mt-0.5 shrink-0 size-8 xl:size-6 flex items-center justify-center rounded-md hover:bg-muted transition-colors text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
          >
            <X className="size-4 shrink-0" />
          </button>
        </div>

        {/* ─── Scrollable body ─────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto">
        {/* Thumbnail preview zone */}
        <div
          className="relative border-b border-border flex items-center justify-center h-44 overflow-hidden shrink-0"
          style={{
            background:
              isImage && !imageError && resolvedUrl
                ? 'repeating-conic-gradient(var(--color-muted) 0% 25%, var(--color-background) 0% 50%) 0 0 / 14px 14px'
                : 'color-mix(in oklch, var(--color-muted) 30%, transparent)',
          }}
        >
          {isImage ? (
            !imageError && imageObjectUrl ? (
              <img
                src={imageObjectUrl}
                alt={item.filename}
                onError={() => setImageError(true)}
                className="w-full h-full object-contain"
              />
            ) : !imageError && resolvedUrl ? (
              <div className="w-[calc(100%-32px)] mx-4 my-4 flex flex-col items-center justify-center gap-2">
                <Skeleton className="w-full h-36 rounded-md" />
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-8">
                <div
                  className="opacity-25 transition-opacity hover:opacity-40"
                  style={{ color }}
                >
                  {getFileIcon('image', 10)}
                </div>
                <span className="text-xs text-muted-foreground/50">
                  Unable to display preview
                </span>
              </div>
            )
          ) : isPdf ? (
            pdfLoading ? (
              <Skeleton className="w-[calc(100%-32px)] mx-4 my-6 rounded-md h-32" />
            ) : previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt={`${item.filename} preview`}
                className="w-full max-h-44 object-contain animate-in fade-in duration-300"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 py-8">
                <FileText className="size-9 text-muted-foreground/20 shrink-0" />
                <span className="text-xs text-muted-foreground/50">
                  PDF Document
                </span>
              </div>
            )
          ) : isScientificText ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => openScientificViewer(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openScientificViewer(item);
                }
              }}
              className="flex flex-col items-center gap-2.5 py-6 px-4 cursor-pointer hover:bg-muted/40 rounded-md transition-colors group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              title="Click to view data table & source code"
            >
              <div className="size-12 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                {ext === 'csv' || ext === 'tsv' ? (
                  <FileSpreadsheet className="size-6" />
                ) : (
                  <FileCode2 className="size-6" />
                )}
              </div>
              <div className="text-center">
                <span className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                  {ext.toUpperCase()} Data
                </span>
                <p className="text-11 text-muted-foreground mt-0.5">
                  Click to open scientific viewer
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-8">
              <div
                className="opacity-20 transition-opacity hover:opacity-30"
                style={{ color }}
              >
                {getFileIcon(fileType, 10)}
              </div>
              <span className="text-xs text-muted-foreground/40">
                {item.isFolder ? 'Folder' : 'File'}
              </span>
            </div>
          )}
        </div>

        {/* Quick actions toolbar */}
        <div className="flex flex-wrap gap-1.5 px-3 py-2 border-b border-border bg-muted/10">
          <button
            type="button"
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-1.5 h-7 px-2 rounded-md text-xs text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            title="Download file"
          >
            <Download className="size-3.5 shrink-0" />
            Download
          </button>

          {!item.isFolder && (
            <button
              type="button"
              onClick={() => openVersionModal(item)}
              className="flex-1 flex items-center justify-center gap-1.5 h-7 px-2 rounded-md text-xs text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              title="Version history & upload new version"
            >
              <History className="size-3.5 shrink-0 text-muted-foreground" />
              Versions
            </button>
          )}

          {isScientificText && (
            <button
              type="button"
              onClick={() => openScientificViewer(item)}
              className="flex-1 flex items-center justify-center gap-1.5 h-7 px-2 rounded-md text-xs text-primary font-medium bg-primary/10 hover:bg-primary/20 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              title="View dataset & code"
            >
              <Table2 className="size-3.5 shrink-0" />
              Dataset
            </button>
          )}

          {(isPdf || isImage) && (
            <button
              type="button"
              onClick={() => void handleExpandInNewTab()}
              className="flex-1 flex items-center justify-center gap-1.5 h-7 px-2 rounded-md text-xs text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              title="Open in new tab"
            >
              <Maximize2 className="size-3.5 shrink-0" />
              Expand
            </button>
          )}
        </div>

        {/* ─── File Details ──────────────── */}
        <div className="px-3.5 py-3.5 border-b border-border">
          <p className="text-xs font-semibold text-foreground mb-3 flex items-center gap-1.5">
            File details
          </p>
          <div className="divide-y divide-border/30">
            {fileDetails.map(({ icon, label, value }) => (
              <div
                key={label}
                className="flex items-start justify-between gap-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 text-muted-foreground shrink-0">
                  {icon}
                  <span>{label}</span>
                </div>
                <span className="font-medium text-foreground text-right break-words max-w-[160px]">
                  {value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ─── Description / Notes ───────────── */}
        <div className="px-3.5 py-3.5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-foreground">
              Description
            </p>
            {!isSaved && (
              <span className="text-11 text-warning font-medium">
                Unsaved
              </span>
            )}
          </div>
          <Textarea
            aria-label="File description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add a description for this file..."
            rows={3}
            className="text-xs resize-none bg-muted/20 border-border placeholder:text-muted-foreground/40 focus-visible:ring-1"
          />

          {!isSaved && (
            <div className="mt-2 flex justify-end">
              <Button
                size="sm"
                onClick={handleSaveDescription}
                disabled={isSavingDescription}
                className="h-7 text-xs gap-1.5 px-3 cursor-pointer"
              >
                {isSavingDescription ? (
                  <Loader2 className="size-3 animate-spin shrink-0" />
                ) : (
                  <Save className="size-3 shrink-0" />
                )}
                Save description
              </Button>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
