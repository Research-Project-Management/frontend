'use client';

import React, { useState } from 'react';
import { Trash2, ChevronUp } from 'lucide-react';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

export interface CompilerLogsFooterProps {
  onClearCacheAndCompile?: () => void;
  outputFiles: string[];
  onDownloadFile: (fileName: string) => void;
  onDownloadAll: () => void;
}

export function CompilerLogsFooter({
  onClearCacheAndCompile,
  outputFiles,
  onDownloadFile,
  onDownloadAll,
}: CompilerLogsFooterProps) {
  const [isOtherFilesOpen, setIsOtherFilesOpen] = useState(false);

  return (
    <footer className="h-10 px-3 border-t border-border bg-surface flex items-center justify-between shrink-0 select-none font-sans">
      {/* Left: Clear cache & recompile button */}
      <div>
        <Button variant="ghost"
          type="button"
          onClick={onClearCacheAndCompile}
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 text-inherit whitespace-normal h-7 px-2.5 rounded-md hover:bg-muted text-foreground text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1 after:content-['']"
          title="Clear cached build files"
        >
          <Trash2 className="size-3.5 shrink-0 text-foreground" />
          <span>Clear cache</span>
        </Button>
      </div>

      {/* Right: Other logs and files Popover */}
      <Popover open={isOtherFilesOpen} onOpenChange={setIsOtherFilesOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline"
            type="button"
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal h-7 px-2.5 rounded-md bg-canvas hover:bg-muted text-foreground text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-border border border-border relative after:absolute after:-inset-1 after:content-['']"
          >
            <span>Other logs and files</span>
            <ChevronUp
              className={cn(
                'size-3.5 shrink-0 text-foreground transition-transform duration-150',
                isOtherFilesOpen && 'rotate-180'
              )}
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="end"
          sideOffset={8}
          className="w-56 p-2.5 bg-popover border border-border text-popover-foreground shadow-raised-300 rounded-md select-none outline-none font-sans"
        >
          <div className="px-2 py-1 text-xs font-medium text-foreground select-none">
            Download output files
          </div>

          {outputFiles.length === 0 ? (
            <div className="px-2 py-3 text-xs text-muted-foreground">
              No output files generated yet
            </div>
          ) : (
            <>
              <div className="my-1.5 max-h-64 overflow-y-auto space-y-0.5">
                {outputFiles.map((file) => (
                  <Button variant="ghost"
                    key={file}
                    type="button"
                    onClick={() => onDownloadFile(file)}
                    className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2 w-full min-h-[28px] text-left px-2 py-1 text-xs text-foreground/90 hover:text-foreground hover:bg-muted rounded-xs transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border truncate"
                    title={`Download ${file}`}
                  >
                    {file}
                  </Button>
                ))}
              </div>

              <Button variant="ghost"
                type="button"
                onClick={onDownloadAll}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2 w-full min-h-[28px] text-left px-2 py-1 text-xs font-normal text-foreground hover:bg-muted rounded-xs transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border"
              >
                Download all ({outputFiles.length})
              </Button>
            </>
          )}
        </PopoverContent>
      </Popover>
    </footer>
  );
}
