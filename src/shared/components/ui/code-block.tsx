'use client';

import { Copy } from 'lucide-react';
import { Button } from './button';
import { cn } from '@/shared/lib/utils';

interface CodeBlockProps {
  value: string;
  onCopy?: () => void;
  copyLabel?: string;
  className?: string;
  preClassName?: string;
}

export function CodeBlock({
  value,
  onCopy,
  copyLabel = 'Copy code',
  className,
  preClassName,
}: CodeBlockProps) {
  return (
    <div className={cn('relative min-h-0 overflow-hidden rounded-md border border-border bg-muted/40', className)}>
      {onCopy && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onCopy}
          aria-label={copyLabel}
          title={copyLabel}
          className="absolute right-2 top-2 z-10 cursor-pointer"
        >
          <Copy className="size-3.5" strokeWidth={1.5} />
        </Button>
      )}
      <pre
        className={cn(
          'max-h-[310px] overflow-auto scrollbar-visible p-3 pr-12 font-mono text-11 leading-relaxed text-foreground whitespace-pre-wrap break-words select-all',
          preClassName,
        )}
      >
        {value}
      </pre>
    </div>
  );
}
