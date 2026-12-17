'use client';

import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  FileCode2,
  FileText,
  GitCompare,
  ShieldCheck,
  Terminal,
  type LucideIcon,
} from 'lucide-react';
import {
  renderDiffContent,
  renderMarkdown,
} from '@/shared/components/markdown/render-markdown';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { useCapsuleBundlePreviewCoordinator } from '../core/repro.coordinator';

interface CapsuleBundlePreviewProps {
  spaceId: string | null;
  capsuleId: string;
}

function getBundleFileIcon(filename: string): LucideIcon {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.sh') || lower.endsWith('.py')) return Terminal;
  if (lower.endsWith('.patch') || lower.endsWith('.diff')) return GitCompare;
  if (lower.includes('sha256') || lower.endsWith('.lock.txt')) return ShieldCheck;
  if (lower.endsWith('.md') || lower.endsWith('.cff') || lower.endsWith('.bib')) {
    return FileText;
  }
  return FileCode2;
}

export function CapsuleBundlePreview({
  spaceId,
  capsuleId,
}: CapsuleBundlePreviewProps) {
  const { bundle, isLoading, copyBundleFile, downloadBundleFile } =
    useCapsuleBundlePreviewCoordinator(spaceId, capsuleId, true);
  const [activeFile, setActiveFile] = useState<string>('reproduce.sh');

  const fileMap = useMemo(
    () =>
      bundle?.files ?? {
        'capsule.json': bundle?.manifestJson ?? '',
        'README.md': bundle?.readmeMarkdown ?? '',
      },
    [bundle],
  );

  const fileNames = useMemo(() => Object.keys(fileMap), [fileMap]);
  const selectedKey =
    fileMap[activeFile] !== undefined ? activeFile : (fileNames[0] ?? '');
  const content = fileMap[selectedKey] ?? '';

  if (isLoading) {
    return (
      <div className="flex h-full min-h-0 flex-col sm:flex-row overflow-hidden bg-background">
        <div className="w-full sm:w-52 shrink-0 border-b sm:border-b-0 sm:border-r border-border bg-panel/40 p-2 space-y-1.5">
          <Skeleton className="h-7 w-full rounded-md" />
          <Skeleton className="h-7 w-5/6 rounded-md" />
          <Skeleton className="h-7 w-4/5 rounded-md" />
          <Skeleton className="h-7 w-3/4 rounded-md" />
        </div>
        <div className="flex-1 min-w-0 p-4 space-y-2 bg-canvas">
          <Skeleton className="h-4 w-48 rounded-sm" />
          <Skeleton className="h-4 w-full rounded-sm" />
          <Skeleton className="h-4 w-11/12 rounded-sm" />
          <Skeleton className="h-4 w-4/5 rounded-sm" />
        </div>
      </div>
    );
  }

  if (fileNames.length === 0) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center p-6 text-12 text-muted-foreground">
        No archived files found in this capsule bundle.
      </div>
    );
  }

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const lowerKey = selectedKey.toLowerCase();
  const isDiff = lowerKey.endsWith('.patch') || lowerKey.endsWith('.diff');
  const isMarkdown = lowerKey.endsWith('.md');

  return (
    <div className="flex h-full min-h-0 flex-col sm:flex-row overflow-hidden bg-background">
      {/* File Explorer Navigation */}
      <nav
        aria-label="Capsule bundle files"
        className="w-full sm:w-56 shrink-0 border-b sm:border-b-0 sm:border-r border-border bg-panel/40 overflow-x-auto sm:overflow-y-auto p-1.5 flex sm:flex-col gap-0.5 select-none"
      >
        <div className="hidden sm:block px-2 py-1 text-11 font-medium text-muted-foreground">
          Bundle Files ({fileNames.length})
        </div>
        {fileNames.map((fname) => {
          const active = fname === selectedKey;
          const Icon = getBundleFileIcon(fname);
          return (
            <Button variant="ghost"
              key={fname}
              type="button"
              onClick={() => setActiveFile(fname)}
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2', 'flex items-center gap-2 h-7 px-2 rounded-md text-left font-mono text-12 shrink-0 sm:w-full cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                active
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-foreground/80 hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <Icon className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
              <span className="truncate">{fname}</span>
            </Button>
          );
        })}
      </nav>

      {/* Primary File Reader Surface */}
      <div className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden bg-canvas">
        <div className="h-8 shrink-0 px-3 border-b border-border bg-background flex items-center justify-between gap-2 select-none">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-12 font-medium text-foreground truncate">
              {selectedKey}
            </span>
            <span className="font-mono text-11 text-muted-foreground tabular-nums shrink-0">
              {lines.length} {lines.length === 1 ? 'line' : 'lines'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void copyBundleFile(selectedKey, content)}
              aria-label={`Copy ${selectedKey}`}
              className="text-11 cursor-pointer"
            >
              <Copy className="size-3 shrink-0 text-foreground" strokeWidth={1.5} />
              <span>Copy</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() =>
                downloadBundleFile(selectedKey, content, bundle?.filenameSlug)
              }
              aria-label={`Download ${selectedKey}`}
              className="text-11 cursor-pointer"
            >
              <Download className="size-3 shrink-0 text-foreground" strokeWidth={1.5} />
              <span>Download</span>
            </Button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto bg-canvas">
          {isDiff ? (
            <div className="min-h-full">{renderDiffContent(content)}</div>
          ) : isMarkdown ? (
            <div className="min-h-full px-6 py-4 text-13 text-foreground leading-relaxed max-w-[82ch] space-y-2.5 select-text">
              {renderMarkdown(content)}
            </div>
          ) : (
            <div className="min-h-full py-2.5 px-3 font-mono text-12 leading-relaxed select-text">
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-[36px_1fr] gap-3">
                  <span className="text-right text-muted-foreground/65 select-none tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="text-foreground whitespace-pre-wrap break-words min-w-0">
                    {line || ' '}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
