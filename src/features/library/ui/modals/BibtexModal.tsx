'use client';

import { useState } from 'react';
import { Check, Copy, Download, FileJson } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/shared/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type { ReaderDocument } from '@/features/library/subsystems/reader/types/reader.types';
import { useReaderClipboard, useReaderFileDownload } from '@/features/library/subsystems/reader/core/use-reader';
import { useExportItemCitationQuery } from '@/features/library/core/coordinator/citation.coordinator';
import { getCanonicalSpaceId } from '@/shared/lib/space-scope';

interface PaperBibtexDialogProps {
  paper: ReaderDocument;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PaperBibtexDialog({
  paper,
  open,
  onOpenChange,
}: PaperBibtexDialogProps) {
  const [format, setFormat] = useState<'bibtex' | 'ris'>('bibtex');
  const { copy, isCopied } = useReaderClipboard();
  const { download } = useReaderFileDownload();

  const { data: exportRes, isLoading } = useExportItemCitationQuery(
    getCanonicalSpaceId() || '',
    paper?.id,
    format,
    { enabled: open && Boolean(paper?.id) },
  );
  const remoteContent = exportRes?.content ?? null;

  const citationKey = paper?.citationKey || paper?.id || 'citation';
  const fallbackString = format === 'bibtex' ? paper?.bibtex || '' : '';
  const contentString =
    remoteContent ||
    fallbackString ||
    (isLoading ? 'Loading citation from server...' : '');

  const handleCopy = async () => {
    if (!contentString || isLoading) return;
    await copy(contentString, format === 'bibtex' ? 'BibTeX' : 'RIS');
  };

  const handleDownload = () => {
    if (!contentString || isLoading) return;
    const ext = format === 'bibtex' ? 'bib' : 'ris';
    const mime =
      format === 'bibtex'
        ? 'application/x-bibtex'
        : 'application/x-research-info-systems';
    download(
      `${citationKey || 'citation'}.${ext}`,
      contentString,
      `${mime};charset=utf-8`,
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-[600px] sm:max-w-[600px] max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden border border-border bg-background shadow-raised-200 rounded-md font-sans">
        <DialogHeader className="p-4 pb-3 border-b border-border bg-background shrink-0">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-md bg-background flex items-center justify-center text-foreground border border-border">
                <FileJson
                  className="size-4 shrink-0 text-foreground"
                  strokeWidth={1.5}
                />
              </div>
              <div>
                <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
                  Citation Export
                </DialogTitle>
                <DialogDescription className="text-12 text-muted-foreground line-clamp-1">
                  {paper.title || 'Academic reference'}
                </DialogDescription>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Citation format"
              className="flex items-center gap-1 bg-muted p-0.5 rounded-md border border-border"
            >
              <Button variant="ghost"
                type="button"
                role="tab"
                aria-selected={format === 'bibtex'}
                onClick={() => setFormat('bibtex')}
                className={cn(
                  'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'px-2.5 py-1 text-12 font-medium rounded-sm transition-colors cursor-pointer relative before:absolute before:-inset-1.5 md:before:hidden outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  format === 'bibtex'
                    ? 'bg-background text-foreground font-medium border border-border-subtle'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                )}
              >
                BibTeX
              </Button>
              <Button variant="ghost"
                type="button"
                role="tab"
                aria-selected={format === 'ris'}
                onClick={() => setFormat('ris')}
                className={cn(
                  'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'px-2.5 py-1 text-12 font-medium rounded-sm transition-colors cursor-pointer relative before:absolute before:-inset-1.5 md:before:hidden outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  format === 'ris'
                    ? 'bg-background text-foreground font-medium border border-border-subtle'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                )}
              >
                RIS
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 bg-background">
          <div className="relative group">
            <pre className="p-3.5 bg-muted border border-border rounded-md font-mono text-11 overflow-x-auto max-h-[340px] text-foreground leading-relaxed select-all">
              {contentString}
            </pre>
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2 p-3 border-t border-border bg-background shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-11 text-muted-foreground font-mono">
              Key: <strong className="text-foreground">@{citationKey}</strong>
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost"
                  type="button"
                  onClick={async () => {
                    await copy(`@${citationKey}`, `@${citationKey}`);
                  }}
                  aria-label="Copy citation key"
                  className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1 text-inherit hover:bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground hover:bg-muted p-1 rounded-sm cursor-pointer transition-colors relative before:absolute before:-inset-2 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <Copy className="size-3" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={6} className="text-11">
                Copy Citation Key
              </TooltipContent>
            </Tooltip>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={isLoading || (!remoteContent && !fallbackString)}
              onClick={handleCopy}
              className="h-8 px-3 text-12 font-medium gap-1.5 border-border bg-background text-foreground hover:bg-muted cursor-pointer rounded-md focus-visible:ring-1 focus-visible:ring-primary focus-visible:outline-none relative before:absolute before:-inset-1 md:before:hidden"
            >
              {isCopied() ? (
                <Check
                  className="size-3.5 text-primary shrink-0"
                  strokeWidth={1.5}
                />
              ) : (
                <Copy
                  className="size-3.5 text-foreground shrink-0"
                  strokeWidth={1.5}
                />
              )}
              <span>{isCopied() ? 'Copied' : 'Copy'}</span>
            </Button>
            <Button
              size="sm"
              disabled={isLoading || (!remoteContent && !fallbackString)}
              onClick={handleDownload}
              className="h-8 px-3 text-12 font-medium gap-1.5 cursor-pointer rounded-md focus-visible:ring-1 focus-visible:ring-primary focus-visible:outline-none relative before:absolute before:-inset-1 md:before:hidden"
            >
              <Download className="size-3.5 shrink-0" strokeWidth={1.5} />
              <span>Download .{format === 'bibtex' ? 'bib' : 'ris'}</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export const BibtexModal = PaperBibtexDialog;
