'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';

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
      <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
        <dt className="text-11 font-medium text-muted-foreground text-right pr-1 select-none">
          Tags
        </dt>
        <dd className="px-2 text-12 text-muted-foreground">—</dd>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[76px_1fr] items-start gap-2 py-0.5">
      <dt className="text-11 font-medium text-muted-foreground text-right pr-1 pt-1 select-none">
        Tags
      </dt>
      <dd className="flex flex-wrap items-center gap-1 px-1.5 min-h-[26px] py-0.5">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex h-5 items-center gap-1 rounded-sm border border-border bg-muted/40 px-1.5 text-11 text-foreground"
          >
            <span>{tag}</span>
            {editable && (
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChangeTags(tags.filter((t) => t !== tag))}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-2.5" strokeWidth={1.5} />
              </button>
            )}
          </span>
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
              className="h-5 w-24 rounded-sm border border-primary bg-background px-1.5 text-11 text-foreground placeholder:text-muted-foreground outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="h-5 rounded-sm px-1.5 text-11 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-colors"
            >
              Add tag
            </button>
          ))}
      </dd>
    </div>
  );
}
