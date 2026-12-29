'use client';

import React from 'react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Check } from 'lucide-react';

export const STATE_PALETTE = [
  { id: 'slate', value: '#8A9093', label: 'Slate' },
  { id: 'dark-gray', value: '#525866', label: 'Dark Gray' },
  { id: 'yellow', value: '#EAB308', label: 'Yellow' },
  { id: 'gold', value: '#CA8A04', label: 'Gold' },
  { id: 'emerald', value: '#10B981', label: 'Emerald' },
  { id: 'green', value: '#22C55E', label: 'Green' },
  { id: 'sky', value: '#0EA5E9', label: 'Sky' },
  { id: 'blue', value: '#3B82F6', label: 'Blue' },
  { id: 'indigo', value: '#6366F1', label: 'Indigo' },
  { id: 'purple', value: '#A855F7', label: 'Purple' },
  { id: 'rose', value: '#F43F5E', label: 'Rose' },
  { id: 'zinc', value: '#71717A', label: 'Zinc' },
];

interface StateInlineFormProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  name: string;
  onNameChange: (val: string) => void;
  description: string;
  onDescriptionChange: (val: string) => void;
  color: string;
  onColorChange: (val: string) => void;
  error: string;
  isColorPickerOpen: boolean;
  onColorPickerOpenChange: (open: boolean) => void;
  submitLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
}

export function StateInlineForm({
  inputRef,
  name,
  onNameChange,
  description,
  onDescriptionChange,
  color,
  onColorChange,
  error,
  isColorPickerOpen,
  onColorPickerOpenChange,
  submitLabel,
  onSubmit,
  onCancel,
}: StateInlineFormProps) {
  return (
    <div className="rounded-md border border-border bg-background p-3.5 space-y-3">
      <div className="space-y-1">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(220px,280px)_1fr] gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Popover open={isColorPickerOpen} onOpenChange={onColorPickerOpenChange}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="relative size-9 rounded-md shrink-0 border border-border hover:scale-105 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                  style={{ backgroundColor: color }}
                  aria-label="Pick state color"
                />
              </PopoverTrigger>
              <PopoverContent className="w-48 p-2.5 shadow-overlay" align="start">
                <div className="grid grid-cols-4 gap-2">
                  {STATE_PALETTE.map((c) => {
                    const isSelected = color?.toLowerCase() === c.value.toLowerCase();
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onColorChange(c.value);
                          onColorPickerOpenChange(false);
                        }}
                        className="relative size-7 rounded-md flex items-center justify-center border border-border cursor-pointer hover:scale-110 transition-transform focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                        style={{ backgroundColor: c.value }}
                        aria-label={c.label}
                      >
                        {isSelected && <Check className="size-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
            <Input
              ref={inputRef}
              aria-label="State name"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="State name"
              autoFocus
              className={`flex-1 min-w-0 h-9 text-13 px-3 bg-background ${error ? 'border-destructive focus-visible:ring-1 focus-visible:ring-destructive' : 'border-border focus-visible:ring-1 focus-visible:ring-ring'}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSubmit();
                if (e.key === 'Escape') onCancel();
              }}
            />
          </div>
          <Input
            aria-label="State description"
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Description (optional)"
            className="w-full min-w-0 h-9 text-13 px-3 rounded-md border border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSubmit();
              if (e.key === 'Escape') onCancel();
            }}
          />
        </div>
        {error && <p className="text-11 text-destructive font-normal pl-11">{error}</p>}
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} className="relative h-8 px-3 text-12 font-medium rounded-md border-border cursor-pointer shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden">
          Cancel
        </Button>
        <Button type="button" size="sm" onClick={onSubmit} className="relative h-8 px-3.5 text-12 font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden">
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
