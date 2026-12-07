'use client';

import React, { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import type { ExperimentItem } from '../../../types/group.types';
import { useTokensCoordinator } from '../core/token.coordinator';
import {
  buildSdkIngestionSnippet,
  SDK_SNIPPET_LANGUAGES,
  type SdkSnippetLanguage,
} from '../core/token.vm';

interface TokenQuickstartPopoverProps {
  spaceId: string | null;
  groups: ExperimentItem[];
}

export function TokenQuickstartPopover({
  spaceId,
  groups,
}: TokenQuickstartPopoverProps) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<SdkSnippetLanguage>('python');
  const { apiBaseUrl, copyWithToast, downloadSdkBundle } = useTokensCoordinator(spaceId);

  const snippet = buildSdkIngestionSnippet(lang, {
    apiBaseUrl,
    token: 'flx_exp_<YOUR_ISSUED_TOKEN>',
    experimentId: groups[0]?.id ?? '<EXPERIMENT_GROUP_ID>',
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            'h-8 px-3 rounded-md text-13 font-medium shadow-none cursor-pointer',
            open && 'bg-muted',
          )}
        >
          <span>SDK Guide</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[480px] max-w-[calc(100vw-2rem)] p-3 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2 select-none">
          <div
            role="tablist"
            aria-label="SDK language"
            className="flex flex-wrap items-center gap-0.5 bg-muted p-0.5 rounded-md"
          >
            {SDK_SNIPPET_LANGUAGES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={lang === item.id}
                onClick={() => setLang(item.id)}
                className={cn(
                  'h-6 px-2.5 text-11 font-medium rounded-sm cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  lang === item.id
                    ? 'bg-background text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void copyWithToast(snippet, 'Copied SDK snippet')}
            aria-label="Copy SDK snippet"
            title="Copy"
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Copy className="size-3.5 shrink-0" strokeWidth={1.5} />
          </button>
        </div>

        <pre className="max-h-64 overflow-auto rounded-md border border-border bg-muted/50 p-2.5 font-mono text-11 text-foreground leading-relaxed select-all">
          {snippet}
        </pre>

        <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-border/60">
          <span className="text-11 font-medium text-muted-foreground">
            Client SDK
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => downloadSdkBundle('flux_exp.py')}
              className="inline-flex items-center h-6 px-2 rounded-md border border-border bg-background hover:bg-muted text-11 font-mono text-foreground cursor-pointer transition-colors"
            >
              flux_exp.py
            </button>
            <button
              type="button"
              onClick={() => downloadSdkBundle('flux_exp.ts')}
              className="inline-flex items-center h-6 px-2 rounded-md border border-border bg-background hover:bg-muted text-11 font-mono text-foreground cursor-pointer transition-colors"
            >
              flux_exp.ts
            </button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
