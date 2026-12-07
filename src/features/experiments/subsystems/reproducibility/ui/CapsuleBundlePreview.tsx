'use client';

import React, { useMemo, useState } from 'react';
import { parsePatch } from 'diff';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/shared/lib/utils';
import { useCapsuleBundlePreviewCoordinator } from '../core/repro.coordinator';

interface CapsuleBundlePreviewProps {
  spaceId: string | null;
  capsuleId: string;
}

export function CapsuleBundlePreview({
  spaceId,
  capsuleId,
}: CapsuleBundlePreviewProps) {
  const { bundle, isLoading } = useCapsuleBundlePreviewCoordinator(
    spaceId,
    capsuleId,
    true,
  );
  const [activeFile, setActiveFile] = useState<string>('reproduce.sh');
  const [isZipping, setIsZipping] = useState(false);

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

  const parsedDiffHunks = useMemo(() => {
    if (!selectedKey.endsWith('.patch') && !selectedKey.endsWith('.diff')) {
      return null;
    }
    const patches = parsePatch(content);
    if (patches.length === 0) return null;
    return patches;
  }, [selectedKey, content]);

  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-background p-2.5 text-11 text-muted-foreground">
        Loading archive file tree...
      </div>
    );
  }

  if (fileNames.length === 0) return null;

  const handleClientZipDownload = async () => {
    if (isZipping || !bundle) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder(bundle.filenameSlug || 'capsule');
      for (const [fname, text] of Object.entries(fileMap)) {
        folder?.file(fname, text);
      }
      const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${bundle.filenameSlug || 'capsule'}.zip`;
      anchor.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsZipping(false);
    }
  };

  const lines = content.replace(/\r\n/g, '\n').split('\n');

  return (
    <div className="rounded-md border border-border bg-background overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-border bg-muted/30 px-2 py-1">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-11 font-medium text-muted-foreground mr-1">
            Files
          </span>
          {fileNames.map((fname) => {
            const active = fname === selectedKey;
            return (
              <button
                key={fname}
                type="button"
                onClick={() => setActiveFile(fname)}
                className={cn(
                  'h-5 rounded-xs px-1.5 font-mono text-10 transition-colors cursor-pointer',
                  active
                    ? 'bg-background text-foreground font-medium border border-border'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {fname}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={isZipping}
          onClick={() => void handleClientZipDownload()}
          title="Build .zip archive locally in browser via JSZip (zero server load)"
          className="inline-flex items-center gap-1 h-5 rounded-xs border border-border bg-background px-1.5 text-10 font-medium text-foreground hover:bg-muted cursor-pointer"
        >
          <Download className="size-2.5" strokeWidth={1.75} />
          <span>{isZipping ? 'Packing...' : 'Pack .zip'}</span>
        </button>
      </div>

      {parsedDiffHunks ? (
        <div className="max-h-48 overflow-auto p-2 font-mono text-11 space-y-1.5">
          {parsedDiffHunks.map((patch, pIdx) => (
            <div key={patch.newFileName ?? pIdx} className="space-y-0.5">
              <div className="text-10 font-semibold text-muted-foreground">
                {patch.oldFileName} → {patch.newFileName}
              </div>
              {patch.hunks.map((hunk, hIdx) => (
                <div key={`${hunk.oldStart}-${hIdx}`}>
                  <div className="bg-primary/10 text-primary px-1.5 py-0.5 rounded-xs text-10">
                    {`@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`}
                  </div>
                  {hunk.lines.map((line, lIdx) => {
                    const isAdd = line.startsWith('+');
                    const isDel = line.startsWith('-');
                    return (
                      <div
                        key={lIdx}
                        className={cn(
                          'px-1.5 whitespace-pre-wrap',
                          isAdd
                            ? 'bg-success/10 text-success'
                            : isDel
                              ? 'bg-destructive/10 text-destructive'
                              : 'text-foreground',
                        )}
                      >
                        {line}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : selectedKey.toLowerCase().endsWith('.md') ? (
        <div className="max-h-52 overflow-auto p-3 text-12 text-foreground space-y-2 [&_h1]:text-13 [&_h1]:font-semibold [&_h2]:text-12 [&_h2]:font-semibold [&_pre]:rounded-sm [&_pre]:bg-muted [&_pre]:p-2 [&_pre]:font-mono [&_pre]:text-11 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      ) : (
        <div className="max-h-48 overflow-auto p-2 font-mono text-11 leading-relaxed">
          {lines.map((line, idx) => (
            <div key={idx} className="grid grid-cols-[28px_1fr] gap-2">
              <span className="text-right text-muted-foreground/60 select-none tabular-nums">
                {idx + 1}
              </span>
              <span className="text-foreground whitespace-pre-wrap break-all">
                {line || ' '}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
