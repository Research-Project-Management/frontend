'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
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
    try {
      await onConfirm(cleaned);
    } catch (_err) {
      // Mutation onError handles user toast feedback
    }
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
        className="sm:max-w-[420px] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Freeze run
          </DialogTitle>
          <DialogDescription className="text-12 text-muted-foreground pt-1">
            Lock <span className="font-medium text-foreground">{runName}</span> as read-only.
            This cannot be undone.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col">
          <div className="px-5 py-3">
            <div className="space-y-1.5">
              <Label htmlFor="freeze-run-reason" className="text-12 font-medium text-foreground">
                Reason
                <span className="font-normal text-muted-foreground ml-1">(optional)</span>
              </Label>
              <Input
                id="freeze-run-reason"
                autoFocus
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter freeze reason"
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <DialogFooter className="px-5 pt-2 pb-4 bg-background shrink-0 flex items-center justify-end gap-2">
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
              variant="default"
              disabled={isLoading}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
            >
              {isLoading && <Loader2 className="size-3.5 animate-spin" />}
              <span>{isLoading ? 'Freezing...' : 'Freeze'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
