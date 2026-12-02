'use client';

import React, { memo, useMemo } from 'react';
import { Terminal } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface SlashMenuCommand {
  name: string;
  usage: string;
  description: string;
}

export const DEFAULT_SLASH_COMMANDS: readonly SlashMenuCommand[] = [
  {
    name: 'plan',
    usage: '/plan [on|off|<task>]',
    description: 'Toggle Plan Mode or draft a multi-step plan.',
  },
  {
    name: 'compact',
    usage: '/compact',
    description: 'Compress earlier turns into a rolling summary.',
  },
  {
    name: 'remember',
    usage: '/remember key=value',
    description: 'Save a workspace preference to memory.',
  },
  {
    name: 'review',
    usage: '/review [focus]',
    description: 'Critique drafts using the Peer Reviewer preset.',
  },
  {
    name: 'cite',
    usage: '/cite [query]',
    description: 'Search library and verify citations.',
  },
];

export interface SlashMenuProps {
  query: string;
  commands?: readonly SlashMenuCommand[];
  onSelect: (command: SlashMenuCommand) => void;
  className?: string;
}

export const SlashMenu = memo(function SlashMenu({
  query,
  commands = DEFAULT_SLASH_COMMANDS,
  onSelect,
  className,
}: SlashMenuProps) {
  const filtered = useMemo(() => {
    const trimmed = query.trimStart();
    if (!trimmed.startsWith('/') || trimmed.includes(' ')) return [];
    const prefix = trimmed.slice(1).toLowerCase();
    return commands.filter((c) => c.name.startsWith(prefix));
  }, [query, commands]);

  if (filtered.length === 0) return null;

  return (
    <div
      role="listbox"
      aria-label="Slash commands"
      className={cn(
        'mb-1.5 rounded-lg border border-border bg-popover p-1 shadow-overlay space-y-0.5',
        className,
      )}
    >
      {filtered.map((cmd) => (
        <button
          key={cmd.name}
          type="button"
          role="option"
          aria-selected={false}
          onClick={() => onSelect(cmd)}
          className="w-full flex flex-col gap-0.5 px-2.5 py-1.5 rounded-md text-left hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 w-full min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Terminal className="size-3.5 text-ai shrink-0" aria-hidden="true" />
              <span className="text-12 font-medium text-foreground shrink-0">
                /{cmd.name}
              </span>
            </div>
            <span className="text-10 font-mono text-muted-foreground truncate max-w-full">
              {cmd.usage}
            </span>
          </div>
          <span className="pl-5 text-11 text-muted-foreground leading-snug break-words">
            {cmd.description}
          </span>
        </button>
      ))}
    </div>
  );
});
