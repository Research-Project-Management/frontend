'use client';

import React, { useState } from 'react';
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

  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-background p-2.5 text-11 text-muted-foreground">
        Loading archive file tree...
      </div>
    );
  }

  const fileMap = bundle?.files ?? {
    'capsule.json': bundle?.manifestJson ?? '',
    'README.md': bundle?.readmeMarkdown ?? '',
  };
  const fileNames = Object.keys(fileMap);
  if (fileNames.length === 0) return null;

  const selectedKey = fileMap[activeFile] !== undefined ? activeFile : fileNames[0];

  return (
    <div className="rounded-md border border-border bg-background overflow-hidden">
      <div className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/30 px-2 py-1">
        <span className="text-11 font-medium text-muted-foreground mr-1.5">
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
      <pre className="max-h-40 overflow-auto p-2.5 font-mono text-11 text-foreground whitespace-pre-wrap">
        {fileMap[selectedKey]}
      </pre>
    </div>
  );
}
