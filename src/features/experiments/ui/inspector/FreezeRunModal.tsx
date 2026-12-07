'use client';

import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

interface FreezeRunModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  runName: string;
  isLoading: boolean;
  onConfirm: (reason: string | undefined) => Promise<void>;
}

const LOCKED_ITEMS = [
  'Summary metrics and step time-series curves',
  'Hyperparameters, tags, benchmark role, and research notes',
  'Environment provenance (device, Git branch, commit SHA, linked artifacts)',
] as const;

export function FreezeRunModal({
  open,
  onOpenChange,
  runName,
  isLoading,
  onConfirm,
}: FreezeRunModalProps) {
  const [reason, setReason] = useState('');
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setReason('');
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reason.trim() || undefined;
    await onConfirm(cleaned);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isLoading) onOpenChange(next);
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="sm:max-w-[460px] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-border bg-background shrink-0">
          <DialogTitle className="flex items-center gap-2 text-14 font-semibold text-foreground tracking-tight">
            <Lock className="size-4 text-foreground shrink-0" strokeWidth={1.75} />
            <span>Freeze experiment run</span>
          </DialogTitle>
          <DialogDescription className="text-12 text-muted-foreground pt-0.5">
            Lock <span className="font-medium text-foreground">{runName}</span> as an
            immutable publication record. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col">
          <div className="px-5 py-4 space-y-4">
            <div className="rounded-md border border-border bg-muted/30 p-3 space-y-1.5">
              <div className="text-11 font-medium text-foreground">
                Permanently locked upon freezing:
              </div>
              <ul className="space-y-1 text-12 text-muted-foreground list-disc pl-4">
                {LOCKED_ITEMS.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="freeze-run-reason" className="text-12 font-medium text-foreground">
                Freeze reason
              </Label>
              <Input
                id="freeze-run-reason"
                autoFocus
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Camera-ready NeurIPS 2027 Table 2"
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <DialogFooter className="px-5 py-3 border-t border-border bg-background shrink-0 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isLoading}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
              className="h-8 px-3 text-13 font-medium rounded-md bg-foreground text-background hover:bg-foreground/90 shadow-none cursor-pointer"
            >
              <Lock className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span>{isLoading ? 'Freezing...' : 'Freeze record'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
