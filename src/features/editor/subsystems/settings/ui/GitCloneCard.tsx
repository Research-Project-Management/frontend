'use client';

/**
 * GitCloneCard.tsx
 *
 * Presentational view for Git Smart-HTTP clone URL & Personal Access Token management.
 * State & token lifecycle live in `useGitClone`.
 */

import React, { useState } from 'react';
import { Check, ChevronDown, Copy } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { useGitClone } from '../hooks/useGitClone';

export interface GitCloneCardProps {
  projectId: string;
  pageId?: string;
  open: boolean;
}

function formatDate(iso?: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function GitCloneCard(props: GitCloneCardProps) {
  const g = useGitClone(props);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="pt-4 border-t border-border">
      <Button variant="ghost"
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit hover:bg-transparent whitespace-normal w-full flex items-center justify-between gap-2 text-left cursor-pointer group outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm"
      >
        <div>
          <span className="text-13 font-medium text-foreground">Direct Git access</span>
          <p className="text-11 text-muted-foreground">
            Clone via Git CLI and manage personal access tokens
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!g.canPush && (
            <span className="text-11 text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
              Read-only
            </span>
          )}
          <ChevronDown
            className={`size-4 text-muted-foreground group-hover:text-foreground transition-transform ${
              expanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </div>
      </Button>

      {expanded && (
        <div className="mt-3.5 space-y-3.5">

      {g.loading ? (
        <div className="bg-background border border-border rounded-md px-2.5 py-1.5 text-11 text-muted-foreground">
          Loading Git repository URL…
        </div>
      ) : g.cloneUrl ? (
        <div className="flex items-center gap-1.5 bg-background border border-border rounded-md px-2.5 py-1">
          <code className="text-11 font-mono text-muted-foreground truncate flex-1 select-all">
            git clone {g.cloneUrl}
          </code>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={g.copyUrl}
                aria-label={g.copiedUrl ? 'Copied' : 'Copy clone command'}
                className="size-6 cursor-pointer shrink-0"
              >
                {g.copiedUrl ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {g.copiedUrl ? 'Copied' : 'Copy clone command'}
            </TooltipContent>
          </Tooltip>
        </div>
      ) : (
        <div className="bg-background border border-border rounded-md px-2.5 py-1.5 text-11 text-muted-foreground">
          {g.loadError ? 'Git clone URL unavailable right now.' : 'Save this page first to generate a Git clone URL.'}
        </div>
      )}

      <div className="pt-2.5 border-t border-border/40 space-y-2">
        <div className="space-y-0.5">
          <span className="text-xs font-medium text-foreground">
            Personal access tokens
          </span>
          <p className="text-11 text-muted-foreground leading-snug">
            When Git prompts for credentials, enter username{' '}
            <code className="font-mono px-1 py-0.5 rounded bg-muted/60 text-foreground">git</code>{' '}
            and your access token as the password.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="text"
            value={g.label}
            disabled={g.creating || g.atLimit}
            maxLength={100}
            onChange={(e) => g.setLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !g.creating && !g.atLimit) {
                e.preventDefault();
                void g.createToken();
              }
            }}
            placeholder="Token name"
            aria-label="Token name"
            className="flex-1 h-8 text-xs bg-background select-text"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={g.createToken}
            disabled={g.creating || g.atLimit}
            className="h-8 px-3 text-xs cursor-pointer shrink-0"
          >
            {g.creating ? 'Creating…' : 'Create'}
          </Button>
        </div>

        {g.newToken && (
          <div className="rounded-md border border-border bg-muted/60 px-2.5 py-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-11 font-medium text-foreground">
                Save this token now. You won&apos;t be able to view it again.
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={g.copyToken}
                    aria-label={g.copiedToken ? 'Copied' : 'Copy token'}
                    className="size-6 cursor-pointer shrink-0"
                  >
                    {g.copiedToken ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={4}>
                  {g.copiedToken ? 'Copied' : 'Copy token'}
                </TooltipContent>
              </Tooltip>
            </div>
            <code className="block font-mono text-11 text-foreground break-all select-all">
              {g.newToken}
            </code>
          </div>
        )}

        {g.tokens.length > 0 && (
          <div className="divide-y divide-border/60 max-h-40 overflow-y-auto">
            {g.tokens.map((tok) => {
              const exp = formatDate(tok.expiresAt);
              const used = formatDate(tok.lastUsedAt);
              const isConfirming = confirmRevokeId === tok.id;
              return (
                <div
                  key={tok.id}
                  className="flex items-center justify-between gap-2 text-11 py-2 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-foreground">
                      {tok.label}{' '}
                      <span className="text-muted-foreground">
                        {tok.prefix}…
                      </span>
                    </div>
                    {(used || exp) && (
                      <div className="text-10 text-muted-foreground truncate">
                        {[used, exp ? `Expires ${exp}` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                  {g.revokingId === tok.id ? (
                    <span className="text-muted-foreground shrink-0">Revoking…</span>
                  ) : isConfirming ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setConfirmRevokeId(null);
                          void g.revokeToken(tok.id);
                        }}
                        className="h-6 px-2 text-11 text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                        aria-label={`Confirm revoking ${tok.label}`}
                      >
                        Confirm
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmRevokeId(null)}
                        className="h-6 px-2 text-11 text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label="Cancel revoke"
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmRevokeId(tok.id)}
                      className="h-6 px-2 text-11 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer shrink-0"
                      aria-label={`Revoke ${tok.label}`}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
        </div>
      )}
    </div>
  );
}
