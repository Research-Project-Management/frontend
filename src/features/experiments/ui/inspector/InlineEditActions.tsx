'use client';

import { Check, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';

interface InlineEditActionsProps {
  onSave: () => void;
  onCancel: () => void;
  saveLabel?: string;
  cancelLabel?: string;
}

export function InlineEditActions({
  onSave,
  onCancel,
  saveLabel = 'Save changes',
  cancelLabel = 'Cancel editing',
}: InlineEditActionsProps) {
  const buttonClass =
    'relative size-6 shrink-0 p-0 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden';

  return (
    <span className="inline-flex shrink-0 items-center gap-0.5">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={saveLabel}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onSave}
        className={buttonClass}
      >
        <Check className="size-3.5" strokeWidth={1.75} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={cancelLabel}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onCancel}
        className={buttonClass}
      >
        <X className="size-3.5" strokeWidth={1.75} />
      </Button>
    </span>
  );
}
