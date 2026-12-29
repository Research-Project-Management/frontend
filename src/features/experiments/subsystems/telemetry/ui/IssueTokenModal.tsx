'use client';

import React, { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { AlertTriangle, Check, Copy, Loader2 } from 'lucide-react';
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
import { SDK_BUNDLES } from '../core/token.vm';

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
  const { issueToken, isIssuing, copyWithToast, downloadSdkBundle, testConnection } =
    useTokensCoordinator(spaceId);

  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [connectionState, setConnectionState] = useState<'idle' | 'testing' | 'connected' | 'error'>('idle');
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setSecret(null);
      setCopied(false);
      setConnectionState('idle');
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
    const ok = await copyWithToast(secret, 'Copied secret token');
    if (ok) setCopied(true);
  };

  const handleTestConnection = async () => {
    if (!secret) return;
    setConnectionState('testing');
    try {
      await testConnection(secret);
      setConnectionState('connected');
    } catch {
      setConnectionState('error');
    }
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
        onEscapeKeyDown={(e) => {
          if ((Boolean(secret) && !copied) || isIssuing) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (isDirty || Boolean(secret) || isIssuing) e.preventDefault();
        }}
        className="sm:max-w-[480px] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            {secret ? 'SDK Token Issued' : 'Issue SDK Token'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Create an ingestion token for logging runs and metrics from external workers.
          </DialogDescription>
        </DialogHeader>

        {!secret ? (
          <form onSubmit={onSubmit} className="flex flex-col">
            <div className="px-5 py-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="token-label" className="text-12 font-medium text-foreground">
                  Label
                </Label>
                <Input
                  id="token-label"
                  autoFocus
                  placeholder="Enter token label"
                  aria-invalid={Boolean(errorMessage)}
                  aria-describedby={errorMessage ? 'token-label-error' : undefined}
                  className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                  {...register('name')}
                />
                {errorMessage && (
                  <p id="token-label-error" role="alert" className="text-12 text-destructive">
                    {errorMessage}
                  </p>
                )}
              </div>
            </div>

            <DialogFooter className="px-5 pt-2 pb-4 bg-background shrink-0 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isIssuing}
                onClick={() => onOpenChange(false)}
                className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isIssuing}
                className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
              >
                {isIssuing && <Loader2 className="size-3.5 animate-spin" />}
                {isIssuing ? 'Issuing...' : 'Issue Token'}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="flex flex-col">
            <div className="px-5 py-4 space-y-4">
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-12 text-foreground"
              >
                <AlertTriangle
                  className="size-3.5 mt-0.5 text-warning shrink-0"
                  strokeWidth={1.75}
                />
                <span>
                  Copy this secret token now. For security, it will not be shown again.
                </span>
              </div>

              <div className="space-y-1.5">
                <Label className="text-12 font-medium text-foreground">Secret Token</Label>
                <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-3 py-1.5 font-mono text-12 text-foreground">
                  <span className="truncate select-all">{secret}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => void handleCopySecret()}
                    className="font-sans text-11 shrink-0 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="size-3" strokeWidth={1.75} />
                    ) : (
                      <Copy className="size-3" strokeWidth={1.5} />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-12 text-muted-foreground">
                    {connectionState === 'connected'
                      ? 'Connection verified.'
                      : connectionState === 'error'
                        ? 'Connection failed. Check the token and API URL.'
                        : 'Verify this token before using it in training code.'}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={connectionState === 'testing'}
                    onClick={() => void handleTestConnection()}
                    className="shrink-0 text-11 cursor-pointer"
                  >
                    {connectionState === 'testing'
                      ? 'Testing...'
                      : connectionState === 'connected'
                        ? 'Connected'
                        : 'Test connection'}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-12 font-medium text-foreground">
                    Shell Environment
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => void copyWithToast(envExportLine, 'Copied export command')}
                    className="text-11 cursor-pointer"
                  >
                    <Copy className="size-3" strokeWidth={1.5} />
                    Copy export
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-md border border-border bg-muted px-3 py-2 font-mono text-11 text-foreground select-all">
                  {envExportLine}
                </pre>
              </div>

              <div className="space-y-1.5">
                <Label className="text-12 font-medium text-foreground">SDK Bundles</Label>
                <div className="flex items-center gap-1.5">
                  {SDK_BUNDLES.map((bundle) => (
                    <Button
                      key={bundle.filename}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => downloadSdkBundle(bundle.filename)}
                      className="h-8 px-2.5 text-11 rounded-md shadow-none cursor-pointer"
                    >
                      {bundle.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <DialogFooter className="px-5 pt-2 pb-4 bg-background shrink-0 flex items-center justify-end gap-2">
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
