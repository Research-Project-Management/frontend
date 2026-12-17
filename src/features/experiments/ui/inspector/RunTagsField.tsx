'use client';

import React, { useRef, useState } from 'react';
import { MinusCircle, Tag } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
interface RunTagsFieldProps {
  tags: string[];
  editable: boolean;
  isAdding?: boolean;
  onAddingChange?: (open: boolean) => void;
  onChangeTags: (nextTags: string[]) => void;
}

interface TagRowProps {
  tag: string;
  editable: boolean;
  onRename: (oldTag: string, newTag: string) => void;
  onRemove: (tag: string) => void;
}

function TagRow({ tag, editable, onRename, onRemove }: TagRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(tag);
  const [prevTag, setPrevTag] = useState(tag);
  const skipBlurRef = useRef(false);

  if (prevTag !== tag) {
    setPrevTag(tag);
    setDraft(tag);
  }

  const commit = () => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    setIsEditing(false);
    const clean = draft.trim().toLowerCase();
    if (!clean) {
      onRemove(tag);
    } else if (clean !== tag) {
      onRename(tag, clean);
    } else {
      setDraft(tag);
    }
  };

  return (
    <div
      className={cn(
        'group flex items-center gap-1.5 px-1.5 min-h-[26px] py-0.5 rounded-md transition-colors',
        isEditing && editable ? 'bg-muted/60' : 'hover:bg-muted/40',
      )}
    >
      <Tag
        className={cn(
          'size-3.5 shrink-0 transition-colors',
          isEditing && editable
            ? 'text-foreground'
            : 'text-muted-foreground group-hover:text-foreground',
        )}
        strokeWidth={1.5}
      />

      {isEditing && editable ? (
        <Input
          autoFocus
          type="text"
          value={draft}
          aria-label={`Edit tag ${tag}`}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              skipBlurRef.current = true;
              setDraft(tag);
              setIsEditing(false);
            }
          }}
          className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 bg-transparent text-12 text-foreground px-1 py-0.5 border-none outline-none ring-0 leading-snug font-sans"
        />
      ) : (
        <span
          title={tag}
          onClick={() => {
            if (editable) {
              setDraft(tag);
              setIsEditing(true);
            }
          }}
          className={cn(
            'flex-1 min-w-0 truncate text-12 text-foreground px-1 py-0.5 leading-snug font-sans',
            editable ? 'cursor-text' : 'cursor-default',
          )}
        >
          {tag}
        </span>
      )}

      {editable && !isEditing && (
        <Button variant="ghost" size="icon-xs"
          type="button"
          aria-label={`Remove tag ${tag}`}
          onClick={() => onRemove(tag)}
          className="size-5 shrink-0 flex items-center justify-center rounded-md opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted-foreground hover:text-destructive hover:bg-muted transition-opacity cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring p-0"
        >
          <MinusCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
        </Button>
      )}
    </div>
  );
}

export function RunTagsField({
  tags,
  editable,
  isAdding: controlledAdding,
  onAddingChange,
  onChangeTags,
}: RunTagsFieldProps) {
  const [internalAdding, setInternalAdding] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const skipBlurRef = useRef(false);

  const isAdding = editable && (controlledAdding ?? internalAdding);

  const setAdding = (next: boolean) => {
    setInternalAdding(next);
    onAddingChange?.(next);
  };

  const commitNew = () => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    const clean = tagDraft.trim().toLowerCase();
    if (clean && !tags.includes(clean)) {
      onChangeTags([...tags, clean]);
    }
    setTagDraft('');
    setAdding(false);
  };

  const cancelNew = () => {
    skipBlurRef.current = true;
    setTagDraft('');
    setAdding(false);
  };

  const handleRename = (oldTag: string, newTag: string) => {
    const next = tags.includes(newTag)
      ? tags.filter((t) => t !== oldTag)
      : tags.map((t) => (t === oldTag ? newTag : t));
    onChangeTags(next);
  };

  const handleRemove = (target: string) => {
    onChangeTags(tags.filter((t) => t !== target));
  };

  if (tags.length === 0 && !isAdding) {
    return <p className="px-1.5 text-12 text-muted-foreground">No tags.</p>;
  }

  return (
    <div className="space-y-0.5">
      {tags.map((tag) => (
        <TagRow
          key={tag}
          tag={tag}
          editable={editable}
          onRename={handleRename}
          onRemove={handleRemove}
        />
      ))}

      {isAdding && (
        <div className="flex items-center gap-1.5 px-1.5 min-h-[26px] py-0.5 rounded-md bg-muted/60">
          <Tag className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
          <Input
            autoFocus
            type="text"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onBlur={commitNew}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitNew();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelNew();
              }
            }}
            placeholder="Add tag..."
            aria-label="New run tag"
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 bg-transparent text-12 text-foreground placeholder:text-muted-foreground px-1 py-0.5 border-none outline-none ring-0 leading-snug font-sans"
          />
          <Button variant="ghost" size="icon-xs"
            type="button"
            aria-label="Cancel adding tag"
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={cancelNew}
            className="size-5 shrink-0 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring p-0"
          >
            <MinusCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
        </div>
      )}
    </div>
  );
}
