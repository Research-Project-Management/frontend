'use client';

import React, { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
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
import type { ExperimentItem } from '../../../types/group.types';
import { useTokensCoordinator } from '../core/token.coordinator';

const issueTokenSchema = z.object({
  name: z.string().trim().min(1, 'Token label is required.').max(128),
});

type IssueTokenFormValues = z.infer<typeof issueTokenSchema>;

interface IssueTokenModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  groups: ExperimentItem[];
}

export function IssueTokenModal({
  open,
  onOpenChange,
  spaceId,
}: IssueTokenModalProps) {
  const { issueToken, isIssuing, copyWithToast, downloadSdkBundle } =
    useTokensCoordinator(spaceId);

  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setSecret(null);
      setCopied(false);
    }
  }

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<IssueTokenFormValues>({
    resolver: zodResolver(issueTokenSchema),
    defaultValues: { name: '' },
  });

  useEffect(() => {
    if (!open) return;
    reset({ name: '' });
  }, [open, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await issueToken(values.name.trim());
      setSecret(res.token);
    } catch (err) {
      setError('root', {
        message: err instanceof Error ? err.message : 'Failed to issue token.',
      });
    }
  });

  const handleCopySecret = async () => {
    if (!secret) return;
    await copyWithToast(secret, 'Copied secret token');
    setCopied(true);
  };

  const envExportLine = secret ? `export FLUX_EXPERIMENT_TOKEN="${secret}"` : '';
  const errorMessage = errors.name?.message ?? errors.root?.message ?? null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isIssuing) onOpenChange(next);
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          if (isDirty || Boolean(secret) || isIssuing) e.preventDefault();
        }}
        className="sm:max-w-[480px] p-6 bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader>
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            {secret ? 'SDK Token Issued' : 'Issue SDK Token'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Create an ingestion token for logging runs and metrics from external workers.
          </DialogDescription>
        </DialogHeader>

        {!secret ? (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="token-label" className="text-11 font-medium text-foreground">
                Label
              </Label>
              <Input
                id="token-label"
                autoFocus
                placeholder="Enter token label"
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('name')}
              />
            </div>

            {errorMessage && (
              <p role="alert" className="text-12 text-destructive">
                {errorMessage}
              </p>
            )}

            <DialogFooter className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={isIssuing}
                onClick={() => onOpenChange(false)}
                className="h-8 px-3 text-13 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isIssuing}
                className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
              >
                {isIssuing ? 'Issuing...' : 'Issue Token'}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-12 text-warning">
              Copy this secret token now. For security, it will not be shown again.
            </p>

            <div className="space-y-1.5">
              <span className="text-11 font-medium text-foreground">Secret Token</span>
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 font-mono text-12 text-foreground">
                <span className="truncate select-all">{secret}</span>
                <button
                  type="button"
                  onClick={() => void handleCopySecret()}
                  className="text-11 font-sans font-medium text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-11 font-medium text-muted-foreground">
                  Shell Environment
                </span>
                <button
                  type="button"
                  onClick={() => void copyWithToast(envExportLine, 'Copied export command')}
                  className="text-11 font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Copy export
                </button>
              </div>
              <pre className="overflow-x-auto rounded-md border border-border bg-muted px-3 py-2 font-mono text-11 text-foreground select-all">
                {envExportLine}
              </pre>
            </div>

            <DialogFooter className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadSdkBundle('flux_exp.py')}
                  className="h-8 px-2.5 font-mono text-11 rounded-md shadow-none cursor-pointer"
                >
                  flux_exp.py
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadSdkBundle('flux_exp.ts')}
                  className="h-8 px-2.5 font-mono text-11 rounded-md shadow-none cursor-pointer"
                >
                  flux_exp.ts
                </Button>
              </div>
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
              >
                Done
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
