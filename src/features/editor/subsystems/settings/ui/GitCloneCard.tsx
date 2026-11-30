'use client';

/**
 * GitCloneCard.tsx
 *
 * Presentational view for Git Smart-HTTP clone URL & Personal Access Token management.
 * State & token lifecycle live in `useGitClone`.
 */

import React, { useState } from 'react';
import { Check, Copy, GitBranch, KeyRound } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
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
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function GitCloneCard(props: GitCloneCardProps) {
  const g = useGitClone(props);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);

  return (
    <div className="p-3.5 rounded-lg border border-border bg-card/40 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch className="size-3.5 text-muted-foreground shrink-0" />
          <span className="text-13 font-medium text-foreground">Git</span>
        </div>
        {!g.canPush && (
          <span className="text-11 text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
            Read-only
          </span>
        )}
      </div>

      {g.loading ? (
        <div className="bg-background border border-border rounded-md px-2.5 py-1.5 text-11 text-muted-foreground">
          Loading Git repository URL…
        </div>
      ) : g.cloneUrl ? (
        <div className="flex items-center gap-1.5 bg-background border border-border rounded-md px-2.5 py-1">
          <code className="text-11 font-mono text-muted-foreground truncate flex-1 select-all">
            git clone {g.cloneUrl}
          </code>
          <Button
            variant="ghost"
            size="icon"
            onClick={g.copyUrl}
            aria-label={g.copiedUrl ? 'Copied' : 'Copy clone command'}
            title={g.copiedUrl ? 'Copied' : 'Copy'}
            className="size-6 cursor-pointer shrink-0"
          >
            {g.copiedUrl ? (
              <Check className="size-3.5" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>
        </div>
      ) : (
        <div className="bg-background border border-border rounded-md px-2.5 py-1.5 text-11 text-muted-foreground">
          {g.loadError ? 'Git clone URL unavailable right now.' : 'Save this page first to generate a Git clone URL.'}
        </div>
      )}

      <div className="pt-2.5 border-t border-border/40 space-y-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5">
            <KeyRound className="size-3 text-muted-foreground shrink-0" />
            <span className="text-xs font-medium text-foreground">
              Personal access tokens
            </span>
          </div>
          <p className="text-11 text-muted-foreground leading-snug">
            When Git prompts for credentials, enter username{' '}
            <code className="font-mono px-1 py-0.5 rounded bg-muted/60 text-foreground">git</code>{' '}
            and your access token as the password.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={g.label}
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
            className="flex-1 h-7 rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-border select-text"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={g.createToken}
            disabled={g.creating || g.atLimit}
            className="h-7 px-2.5 text-xs cursor-pointer shrink-0"
          >
            {g.creating ? 'Creating…' : 'Create'}
          </Button>
        </div>

        {g.newToken && (
          <div className="rounded-md border border-border bg-muted/60 px-2.5 py-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-11 font-medium text-foreground">
                Copy this token now — it won&apos;t be shown again
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={g.copyToken}
                aria-label={g.copiedToken ? 'Copied' : 'Copy token'}
                title={g.copiedToken ? 'Copied' : 'Copy'}
                className="size-6 cursor-pointer shrink-0"
              >
                {g.copiedToken ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </Button>
            </div>
            <code className="block font-mono text-11 text-foreground break-all select-all">
              {g.newToken}
            </code>
          </div>
        )}

        {g.tokens.length > 0 && (
          <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
            {g.tokens.map((tok) => {
              const exp = formatDate(tok.expiresAt);
              const used = formatDate(tok.lastUsedAt);
              const isConfirming = confirmRevokeId === tok.id;
              return (
                <div
                  key={tok.id}
                  className="flex items-center justify-between gap-2 text-11 bg-background border border-border/60 rounded px-2.5 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-foreground">
                      {tok.label}{' '}
                      <span className="text-muted-foreground">
                        {tok.prefix}…
                      </span>
                    </div>
                    {(used || exp) && (
                      <div className="text-[10px] text-muted-foreground truncate">
                        {[used, exp ? `Expires ${exp}` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                  {g.revokingId === tok.id ? (
                    <span className="text-muted-foreground shrink-0">Revoking…</span>
                  ) : isConfirming ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmRevokeId(null);
                          void g.revokeToken(tok.id);
                        }}
                        className="font-medium text-destructive hover:underline cursor-pointer"
                        aria-label={`Confirm revoking ${tok.label}`}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRevokeId(null)}
                        className="text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label="Cancel revoke"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRevokeId(tok.id)}
                      className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0"
                      aria-label={`Revoke ${tok.label}`}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
