'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FlaskConical,
  LibraryBig,
  PenLine,
  Search,
} from 'lucide-react';
import { WorkItemsIcon } from '@/shared/components/icons';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { contractGetPath } from '@/shared/lib/contract-api';
import { cn } from '@/shared/lib/utils';

type ResourceTab = 'work_items' | 'library' | 'experiments' | 'writing';

interface ResourceItem {
  id: string;
  title: string;
  subtitle?: string;
  href: string;
  kind: ResourceTab;
}

interface ChatResourcePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId?: string;
  onSelect: (item: ResourceItem) => void;
}

export function ChatResourcePickerDialog({
  open,
  onOpenChange,
  spaceId,
  onSelect,
}: ChatResourcePickerDialogProps) {
  const [tab, setTab] = useState<ResourceTab>('work_items');
  const [search, setSearch] = useState('');

  const {
    data: items = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<ResourceItem[]>({
    queryKey: ['chat-resource-picker', spaceId, tab],
    enabled: open && Boolean(spaceId),
    queryFn: async () => {
      if (!spaceId) return [];
      if (tab === 'work_items') {
        const res = await contractGetPath('/api/v1/spaces/{spaceId}/work-items', { spaceId } as never, { params: { limit: 25 } }) as {
          items?: Array<{ id: string; title: string; sequenceId?: number }>;
        };
        return (res?.items ?? []).map((item) => ({
          id: item.id,
          title: item.title || 'Untitled work item',
          subtitle: item.sequenceId ? `#${item.sequenceId}` : undefined,
          href: `/spaces/${spaceId}/work-items/${item.id}`,
          kind: 'work_items',
        }));
      }
      if (tab === 'library') {
        const res = await contractGetPath('/api/v1/spaces/{spaceId}/library/items', { spaceId } as never, { params: { limit: 25 } }) as {
          items?: Array<{ id: string; title: string; year?: number | null }>;
        };
        return (res?.items ?? []).map((item) => ({
          id: item.id,
          title: item.title || 'Untitled paper',
          subtitle: item.year ? String(item.year) : undefined,
          href: `/library`,
          kind: 'library',
        }));
      }
      if (tab === 'experiments') {
        const res = await contractGetPath('/api/v1/spaces/{spaceId}/experiments', { spaceId } as never, { params: { limit: 25 } }) as {
          items?: Array<{ id: string; name: string; status?: string }>;
        };
        return (res?.items ?? []).map((item) => ({
          id: item.id,
          title: item.name || 'Untitled experiment',
          subtitle: item.status,
          href: `/spaces/${spaceId}/experiments`,
          kind: 'experiments',
        }));
      }
      const res = await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs', { spaceId } as never, { params: { limit: 25 } }) as {
        items?: Array<{ id: string; title: string; status?: string }>;
      };
      return (res?.items ?? []).map((item) => ({
        id: item.id,
        title: item.title || 'Untitled',
        subtitle: item.status,
        href: `/spaces/${spaceId}/writing/${item.id}`,
        kind: 'writing',
      }));
    },
  });

  const filtered = search.trim()
    ? items.filter((item) =>
        item.title.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : items;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 py-3.5 border-b border-border">
          <DialogTitle className="text-14 font-semibold text-foreground">
            Attach from space
          </DialogTitle>
        </DialogHeader>

        <div className="flex min-h-[360px] max-h-[460px]">
          {/* Left Category Sidebar */}
          <nav
            aria-label="Resource categories"
            className="w-44 shrink-0 border-r border-border bg-muted/20 p-2.5 flex flex-col gap-0.5"
          >
            {(
              [
                { key: 'work_items', label: 'Work items', icon: WorkItemsIcon },
                { key: 'library', label: 'Library', icon: LibraryBig },
                { key: 'experiments', label: 'Experiments', icon: FlaskConical },
                { key: 'writing', label: 'Writing', icon: PenLine },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={cn(
                    'flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-13 transition-colors cursor-pointer text-left',
                    active
                      ? 'bg-muted text-foreground font-medium'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground font-normal',
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Content: Search + List */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <div className="px-3 border-b border-border/60 shrink-0">
              <div className="relative flex items-center">
                <Search
                  className="size-3.5 text-muted-foreground shrink-0 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search items..."
                  className="w-full h-10 pl-2.5 pr-2 bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-0"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5">
              {isLoading ? (
                <p className="py-16 text-center text-13 text-muted-foreground">
                  Loading...
                </p>
              ) : isError ? (
                <ErrorState
                  title="Unable to load items"
                  description={
                    error instanceof Error
                      ? error.message
                      : 'Please try again.'
                  }
                  action={
                    <button
                      type="button"
                      onClick={() => void refetch()}
                      className="text-12 font-medium text-primary hover:underline cursor-pointer"
                    >
                      Retry
                    </button>
                  }
                  className="py-10"
                />
              ) : filtered.length === 0 ? (
                <EmptyState
                  title={search.trim() ? 'No matching items' : 'No items yet'}
                  description={
                    search.trim()
                      ? 'Try a different search term.'
                      : 'Items from this module will appear here.'
                  }
                  className="py-10"
                />
              ) : (
                <div className="space-y-0.5">
                  {filtered.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelect(item);
                        onOpenChange(false);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-md text-left hover:bg-muted transition-colors cursor-pointer"
                    >
                      <span className="text-13 font-medium text-foreground truncate">
                        {item.title}
                      </span>
                      {item.subtitle && (
                        <span className="text-12 text-muted-foreground shrink-0">
                          {item.subtitle}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
