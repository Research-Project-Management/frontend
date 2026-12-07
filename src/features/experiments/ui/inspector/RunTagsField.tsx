'use client';

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';

interface RunTagsFieldProps {
  tags: string[];
  editable: boolean;
  onChangeTags: (nextTags: string[]) => void;
}

export function RunTagsField({ tags, editable, onChangeTags }: RunTagsFieldProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [tagDraft, setTagDraft] = useState('');

  const commit = () => {
    const clean = tagDraft.trim().toLowerCase();
    if (clean && !tags.includes(clean)) {
      onChangeTags([...tags, clean]);
    }
    setTagDraft('');
    setIsAdding(false);
  };

  if (tags.length === 0 && !editable) {
    return (
      <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
        <dt className="text-11 font-medium text-muted-foreground text-right pr-1 select-none">
          Tags
        </dt>
        <dd className="px-2 text-12 text-muted-foreground">—</dd>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[76px_minmax(0,1fr)] items-start gap-2 py-0.5">
      <dt className="text-11 font-medium text-muted-foreground text-right pr-1 pt-1 select-none">
        Tags
      </dt>
      <dd className="flex flex-wrap items-center gap-1 px-1.5 min-h-[26px] py-0.5 min-w-0">
        {tags.map((tag) => (
          <Badge
            key={tag}
            variant="secondary"
            title={tag}
            className="h-5 max-w-full gap-1 px-1.5 text-11 font-normal"
          >
            <span className="truncate max-w-[144px]">{tag}</span>
            {editable && (
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChangeTags(tags.filter((t) => t !== tag))}
                className="text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
              >
                <X className="size-2.5" strokeWidth={1.5} />
              </button>
            )}
          </Badge>
        ))}
        {editable &&
          (isAdding ? (
            <input
              autoFocus
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setTagDraft('');
                  setIsAdding(false);
                }
              }}
              placeholder="Tag name"
              aria-label="New run tag"
              className="h-5 w-24 rounded-md border border-primary bg-background px-1.5 text-11 text-foreground placeholder:text-muted-foreground outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="inline-flex h-5 items-center gap-1 rounded-sm border border-dashed border-border bg-muted/20 px-1.5 text-11 text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
            >
              <Plus className="size-2.5 shrink-0" strokeWidth={1.75} />
              <span>Add tag</span>
            </button>
          ))}
      </dd>
    </div>
  );
}
