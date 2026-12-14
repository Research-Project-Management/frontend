'use client';

import React, { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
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
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const { apiBaseUrl, copyWithToast, downloadSdkBundle } = useTokensCoordinator(spaceId);

  const snippet = buildSdkIngestionSnippet(lang, {
    apiBaseUrl,
    token: 'flx_exp_<YOUR_ISSUED_TOKEN>',
    experimentId: selectedGroupId ?? groups[0]?.id ?? '<EXPERIMENT_GROUP_ID>',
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
        className="w-[520px] max-w-[calc(100vw-2rem)] p-3 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2 select-none">
          <Tabs
            value={lang}
            onValueChange={(v) => {
              const matched = SDK_SNIPPET_LANGUAGES.find((item) => item.id === v);
              if (matched) setLang(matched.id);
            }}
          >
            <TabsList aria-label="SDK language" className="h-7 p-0.5 rounded-md">
              {SDK_SNIPPET_LANGUAGES.map((item) => (
                <TabsTrigger
                  key={item.id}
                  value={item.id}
                  className="h-6 px-2.5 text-11 rounded-sm shadow-none cursor-pointer"
                >
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => void copyWithToast(snippet, 'Copied SDK snippet')}
            aria-label="Copy SDK snippet"
            title="Copy"
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Copy className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
        </div>

        <pre className="max-h-64 overflow-auto rounded-md border border-border bg-muted/50 p-2.5 font-mono text-11 text-foreground leading-relaxed select-all">
          {snippet}
        </pre>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
          <span className="text-11 font-medium text-muted-foreground">
            Client SDK
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => downloadSdkBundle('flux-exp-pkg.zip')}
              title="Installable PEP 621 package with pyproject.toml, .pyi stubs & flux-exp sync CLI"
              className="font-mono text-11 cursor-pointer"
            >
              pip pkg (.zip)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => downloadSdkBundle('flux_exp.py')}
              className="font-mono text-11 cursor-pointer"
            >
              flux_exp.py
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => downloadSdkBundle('flux_exp.ts')}
              className="font-mono text-11 cursor-pointer"
            >
              flux_exp.ts
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
