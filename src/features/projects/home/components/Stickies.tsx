'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Loader2, Search, X } from 'lucide-react';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { useSticky } from '@/features/projects/stickies/hooks/use-sticky';
import Card from '@/features/projects/stickies/components/card/Card';
import type { Sticky } from '@/features/projects/stickies/types/sticky.types';
import { stripHtml } from '@/features/projects/stickies/utils/sticky.utils';
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";

export default function Stickies() {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const { query, mutations } = useSticky();
  const notes = useMemo(() => (query.data || []) as Sticky[], [query.data]);
  const isLoading = query.isLoading;
  const isCreating = mutations.create.isPending;

  const filteredNotes = useMemo(() => {
    if (!searchQuery.trim()) return notes;
    const lower = searchQuery.toLowerCase();
    return notes.filter((n) =>
      n.title?.toLowerCase().includes(lower) ||
      stripHtml(n.content || '').toLowerCase().includes(lower)
    );
  }, [notes, searchQuery]);

  const preview = useMemo(() => Array.isArray(filteredNotes) ? filteredNotes.slice(0, 8) : [], [filteredNotes]);
  const hasMore = filteredNotes.length > 4;

  const handleAdd = () => {
    if (mutations.create.isPending) return;
    mutations.create.mutate({});
  };

  return (
    <div className="@container w-full">
      <div className="flex items-center justify-between mb-4 px-1">
        <h2 className="text-16 font-semibold tracking-tight text-foreground select-none">
          Stickies
        </h2>
        <div className="flex items-center gap-4">
          <div className="relative flex items-center h-8">
            {isSearchExpanded ? (
              <div className="flex items-center animate-in fade-in slide-in-from-right-2 duration-200">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-foreground shrink-0 pointer-events-none" />
                  <Input
                    aria-label="Search stickies"
                    type="text"
                    autoFocus
                    placeholder="Search stickies..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onBlur={() => {
                      if (!searchQuery) setIsSearchExpanded(false);
                    }}
                    className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] h-8 w-[160px] sm:w-[200px] rounded-md border border-border bg-background pl-8 pr-8 text-13 text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none transition-colors"
                  />
                  {searchQuery ? (
                    <Button variant="ghost"
                      aria-label="Clear search"
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearchQuery('');
                      }}
                      className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0.5 hover:bg-transparent absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-0.5 rounded transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none touch-manipulation [@media(pointer:fine)]:after:hidden after:absolute after:-inset-2 after:content-['']"
                    >
                      <X className="size-3.5 shrink-0" />
                    </Button>
                  ) : (
                    <Button variant="ghost"
                      aria-label="Close search"
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setIsSearchExpanded(false);
                      }}
                      className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0.5 hover:bg-transparent absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-0.5 rounded transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none touch-manipulation [@media(pointer:fine)]:after:hidden after:absolute after:-inset-2 after:content-['']"
                    >
                      <X className="size-3.5 shrink-0" />
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <Button
                aria-label="Search stickies"
                type="button"
                onClick={() => setIsSearchExpanded(true)}
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1 text-inherit hover:bg-transparent relative flex items-center justify-center text-foreground hover:bg-muted rounded-md p-1 transition-colors cursor-pointer focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none touch-manipulation [@media(pointer:fine)]:after:hidden after:absolute after:-inset-1.5 after:content-['']"
                title="Search stickies"
              >
                <Search className='size-3.5 text-foreground shrink-0' />
              </Button>
            )}
          </div>
          <Button
            type="button"
            onClick={handleAdd}
            disabled={isCreating}
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start relative flex items-center gap-1.5 text-12 font-medium text-primary hover:underline transition-colors disabled:opacity-50 cursor-pointer focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none rounded-sm touch-manipulation [@media(pointer:fine)]:after:hidden after:absolute after:-inset-1.5 after:content-['']"
          >
            {isCreating ? (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-primary shrink-0" />
            ) : (
              <Plus className="size-3.5 text-primary shrink-0" />
            )}
            Add sticky
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 @sm:grid-cols-2 @3xl:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-[250px] rounded-md border border-border bg-card p-4 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <Skeleton className="h-4 w-3/4 rounded-sm" />
                <Skeleton className="h-3 w-full rounded-sm opacity-60" />
                <Skeleton className="h-3 w-5/6 rounded-sm opacity-60" />
              </div>
              <Skeleton className="h-3 w-1/3 rounded-sm opacity-40" />
            </div>
          ))}
        </div>
      ) : (
        <div className="relative">
          <div className={`grid grid-cols-1 @sm:grid-cols-2 @3xl:grid-cols-4 gap-3.5 ${hasMore ? 'max-h-[560px] overflow-hidden' : ''}`}>
            {preview.map((note) => (
              <div key={note.id} className="h-[250px] flex flex-col">
                <Card
                  sticky={note}
                  className="h-full"
                  onUpdate={(id, updates) => mutations.update.mutate({ stickyId: id, updates })}
                  onDelete={(id) => mutations.remove.mutate(id)}
                />
              </div>
            ))}
          </div>
          {hasMore && (
            <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-background via-background/90 to-transparent flex items-end justify-center pb-2">
              <Link
                href="/stickies"
                className="pointer-events-auto relative text-12 font-medium text-primary hover:underline transition-colors shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring touch-manipulation sm:after:hidden after:absolute after:-inset-1.5 after:content-['']"
              >
                Show all
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
