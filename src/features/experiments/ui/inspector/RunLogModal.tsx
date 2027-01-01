'use client';

import { useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';

interface RunLogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (entry: { level: 'info' | 'warn' | 'error'; message: string }) => Promise<unknown>;
  isSubmitting?: boolean;
}

export function RunLogModal({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting = false,
}: RunLogModalProps) {
  const [level, setLevel] = useState<'info' | 'warn' | 'error'>('info');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const clean = message.trim();
    if (!clean) {
      setError('Enter a console log message.');
      return;
    }
    setError(null);
    try {
      await onSubmit({ level, message: clean });
      setMessage('');
      setLevel('info');
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to append log.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md gap-4 rounded-md border border-border bg-background p-5 shadow-raised-200">
        <DialogHeader className="text-left">
          <DialogTitle className="text-14 font-semibold tracking-tight">Add console log</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="run-log-level" className="text-12 font-medium text-foreground">Level</label>
            <Select value={level} onValueChange={(value) => {
              if (value === 'info' || value === 'warn' || value === 'error') setLevel(value);
            }}>
              <SelectTrigger id="run-log-level" size="sm" className="w-full text-12">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="info">Info</SelectItem>
                <SelectItem value="warn">Warn</SelectItem>
                <SelectItem value="error">Error</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="run-log-message" className="text-12 font-medium text-foreground">Message</label>
            <Input
              id="run-log-message"
              autoFocus
              value={message}
              disabled={isSubmitting}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void submit();
                }
              }}
              placeholder="Describe the event"
              className="h-8 text-12 font-mono"
            />
          </div>
          {error && <p className="text-12 text-destructive" role="alert">{error}</p>}
        </div>

        <DialogFooter className="flex-row justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" disabled={isSubmitting} onClick={() => void submit()}>
            {isSubmitting ? 'Saving...' : 'Add log'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
