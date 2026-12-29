'use client';

import React, { useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import { CodeBlock } from '@/shared/components/ui/code-block';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { useTokensCoordinator } from '../core/token.coordinator';
import {
  buildSdkIngestionSnippet,
  SDK_BUNDLES,
  SDK_SNIPPET_LANGUAGES,
  type SdkSnippetLanguage,
} from '../core/token.vm';

interface TokenQuickstartPopoverProps {
  spaceId: string | null;
}

export function TokenQuickstartPopover({
  spaceId,
}: TokenQuickstartPopoverProps) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<SdkSnippetLanguage>('python');
  const openModal = useExperimentsUIStore((s) => s.openModal);
  const { apiBaseUrl, copyWithToast, downloadSdkBundle, visibleTokens } =
    useTokensCoordinator(spaceId);
  const hasIssuedToken = visibleTokens.length > 0;
  const snippet = buildSdkIngestionSnippet(lang, {
    apiBaseUrl,
    token: 'flx_exp_<YOUR_ISSUED_TOKEN>',
    experimentId: '<EXPERIMENT_ID>',
  });

  const openIssueToken = () => {
    setOpen(false);
    openModal('issue-token');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            'h-8 px-3 rounded-md text-13 font-medium shadow-none cursor-pointer',
            open && 'bg-muted',
          )}
        >
          SDK Guide
        </Button>
      </DialogTrigger>

      <DialogContent
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="flex h-auto max-h-[min(560px,calc(100dvh-2rem))] flex-col sm:max-w-[820px] p-0 gap-0 overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="shrink-0 px-5 pt-4 pb-3">
          <DialogTitle className="text-14 font-semibold tracking-tight text-foreground">
            SDK Guide
          </DialogTitle>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3">
          <ol className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-3" aria-label="SDK setup steps">
            <li className="rounded-md border border-border px-3 py-2">
              <div className="flex items-center gap-2 text-13 font-medium text-foreground">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-11 font-semibold text-background">1</span>
                Create a token
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 pl-7">
                <p className="text-12 leading-relaxed text-muted-foreground">
                  {hasIssuedToken ? 'Token already issued.' : 'Secret is shown once.'}
                </p>
                {!hasIssuedToken && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={openIssueToken}
                    className="h-7 shrink-0 px-2.5 text-12 cursor-pointer"
                  >
                    Issue Token
                  </Button>
                )}
              </div>
            </li>
            <li className="rounded-md border border-border px-3 py-2">
              <div className="flex items-center gap-2 text-13 font-medium text-foreground">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-11 font-semibold text-background">2</span>
                Set an experiment ID
              </div>
              <div className="mt-1 space-y-1.5 pl-7">
                <p className="text-12 leading-relaxed text-muted-foreground">
                  Replace the placeholder in the copied code.
                </p>
              </div>
            </li>
            <li className="rounded-md border border-border px-3 py-2">
              <div className="flex items-center gap-2 text-13 font-medium text-foreground">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-11 font-semibold text-background">3</span>
                Choose a client
              </div>
              <p className="mt-1 pl-7 text-12 leading-relaxed text-muted-foreground">
                Select Python, TypeScript, or cURL below, then run the code.
              </p>
            </li>
          </ol>

          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="flex items-center gap-2">
              <Tabs
                value={lang}
                onValueChange={(value) => {
                  const matched = SDK_SNIPPET_LANGUAGES.find((item) => item.id === value);
                  if (matched) setLang(matched.id);
                }}
                className="min-w-0 flex-1"
              >
                <TabsList
                  aria-label="SDK language"
                  className="h-auto min-h-8 max-w-full flex-wrap justify-start gap-1 overflow-visible rounded-md bg-background p-0 select-none"
                >
                  {SDK_SNIPPET_LANGUAGES.map((item) => (
                    <TabsTrigger
                      key={item.id}
                      value={item.id}
                      className="h-8 shrink-0 rounded-md bg-background px-2.5 text-12 shadow-none cursor-pointer select-none data-[state=active]:bg-muted"
                    >
                      {item.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0 gap-1.5 text-12 cursor-pointer"
                  >
                    Download SDK
                    <ChevronDown className="size-3.5" strokeWidth={1.5} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={6} className="min-w-44 p-1.5">
                  {SDK_BUNDLES.map((bundle) => (
                    <DropdownMenuItem
                      key={bundle.filename}
                      onClick={() => downloadSdkBundle(bundle.filename)}
                      className="h-8 cursor-pointer text-12"
                    >
                      {bundle.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <CodeBlock
              value={snippet}
              onCopy={() => void copyWithToast(snippet, 'Copied SDK snippet')}
              className="min-h-[180px] max-h-[300px] flex-none"
              preClassName="h-auto max-h-[300px]"
            />
          </div>
        </div>

      </DialogContent>
    </Dialog>
  );
}
