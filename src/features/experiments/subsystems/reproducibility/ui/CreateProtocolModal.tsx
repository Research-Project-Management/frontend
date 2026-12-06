'use client';

import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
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
import { Textarea } from '@/shared/components/ui/textarea';
import { useProtocolsCoordinator } from '../core/repro.coordinator';
import { deriveProtocolCode } from '../core/repro.vm';

interface DraftStep {
  title: string;
  commandOrAction: string;
}

interface CreateProtocolModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
}

export function CreateProtocolModal({
  open,
  onOpenChange,
  spaceId,
}: CreateProtocolModalProps) {
  const { allProtocols, createProtocol, isCreating } = useProtocolsCoordinator(spaceId);

  const [title, setTitle] = useState('');
  const [version, setVersion] = useState('1.0');
  const [abstract, setAbstract] = useState('');
  const [steps, setSteps] = useState<DraftStep[]>([{ title: '', commandOrAction: '' }]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTitle('');
    setVersion('1.0');
    setAbstract('');
    setSteps([{ title: '', commandOrAction: '' }]);
  }, [open]);

  const isDirty = Boolean(
    title.trim() ||
      abstract.trim() ||
      steps.some((s) => s.title.trim() || s.commandOrAction.trim()),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Protocol title is required.');
      return;
    }

    try {
      await createProtocol({
        code: deriveProtocolCode(cleanTitle, allProtocols),
        title: cleanTitle,
        version: version.trim() || '1.0',
        abstract: abstract.trim() || undefined,
        steps: steps
          .filter((s) => s.title.trim())
          .map((s, idx) => ({
            stepNumber: idx + 1,
            title: s.title.trim(),
            commandOrAction: s.commandOrAction.trim() || s.title.trim(),
            isVerified: false,
          })),
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save protocol.');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isCreating) onOpenChange(next);
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          if (isDirty || isCreating) e.preventDefault();
        }}
        className="sm:max-w-[500px] p-6 bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader>
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            New Protocol
          </DialogTitle>
          <DialogDescription className="sr-only">
            Define a standardized lab protocol with verifiable execution steps.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-4 gap-3">
            <div className="col-span-3 space-y-1.5">
              <Label htmlFor="prot-title" className="text-11 font-medium text-foreground">
                Title
              </Label>
              <Input
                id="prot-title"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter protocol title"
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prot-version" className="text-11 font-medium text-foreground">
                Version
              </Label>
              <Input
                id="prot-version"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.0"
                className="h-8 text-13 font-mono bg-background border-border rounded-md"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prot-abstract" className="text-11 font-medium text-foreground">
              Abstract
            </Label>
            <Textarea
              id="prot-abstract"
              rows={2}
              value={abstract}
              onChange={(e) => setAbstract(e.target.value)}
              placeholder="Add a brief abstract"
              className="text-13 bg-background border-border rounded-md resize-none placeholder:text-muted-foreground"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-11 font-medium text-foreground">
                Execution Steps{' '}
              </Label>
              <button
                type="button"
                onClick={() => setSteps((prev) => [...prev, { title: '', commandOrAction: '' }])}
                className="inline-flex items-center gap-1 text-11 font-medium text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <Plus className="size-3 shrink-0" strokeWidth={1.5} />
                <span>Add step</span>
              </button>
            </div>

            <div className="max-h-48 overflow-y-auto space-y-2 pr-0.5">
              {steps.map((step, idx) => (
                <div
                  key={`draft-step-${idx}`}
                  className="rounded-md bg-muted/40 p-2 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={step.title}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, title: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder="Step title"
                      aria-label="Step title"
                      className="h-8 text-12 bg-background border-border rounded-md placeholder:text-muted-foreground"
                    />
                    {steps.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove step"
                        className="size-7 shrink-0 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                      >
                        <X className="size-3.5 shrink-0" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                  <Input
                    value={step.commandOrAction}
                    onChange={(e) =>
                      setSteps((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, commandOrAction: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Command or instruction"
                    aria-label="Step command"
                    className="h-8 text-11 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                  />
                </div>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-12 text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={isCreating}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isCreating}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
            >
              {isCreating ? 'Creating...' : 'Create Protocol'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
