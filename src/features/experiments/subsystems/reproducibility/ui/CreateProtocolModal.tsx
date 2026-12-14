'use client';

import React, { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm } from 'react-hook-form';
import { Loader2, Plus, X } from 'lucide-react';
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
import { Textarea } from '@/shared/components/ui/textarea';
import { useProtocolsCoordinator } from '../core/repro.coordinator';
import { deriveProtocolCode } from '../core/repro.vm';

const createProtocolSchema = z.object({
  title: z.string().trim().min(1, 'Protocol title is required.').max(255),
  version: z.string(),
  abstract: z.string(),
  steps: z.array(
    z.object({
      title: z.string(),
      commandOrAction: z.string(),
    }),
  ),
});

type CreateProtocolValues = z.infer<typeof createProtocolSchema>;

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

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<CreateProtocolValues>({
    resolver: zodResolver(createProtocolSchema),
    defaultValues: {
      title: '',
      version: '1.0',
      abstract: '',
      steps: [{ title: '', commandOrAction: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'steps',
  });

  useEffect(() => {
    if (!open) return;
    reset({
      title: '',
      version: '1.0',
      abstract: '',
      steps: [{ title: '', commandOrAction: '' }],
    });
  }, [open, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const cleanTitle = values.title.trim();
    try {
      await createProtocol({
        code: deriveProtocolCode(cleanTitle, allProtocols),
        title: cleanTitle,
        version: values.version.trim() || '1.0',
        abstract: values.abstract.trim() || undefined,
        steps: values.steps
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
      setError('root', {
        message: err instanceof Error ? err.message : 'Failed to save protocol.',
      });
    }
  });

  const rootErrorMessage = errors.root?.message ?? null;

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
        className="sm:max-w-[500px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            New Protocol
          </DialogTitle>
          <DialogDescription className="sr-only">
            Define a standardized lab protocol with verifiable execution steps.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          <div className="grid grid-cols-4 gap-3">
            <div className="col-span-3 space-y-1.5">
              <Label htmlFor="prot-title" className="text-12 font-medium text-foreground">
                Title
              </Label>
              <Input
                id="prot-title"
                autoFocus
                placeholder="Enter protocol title"
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? 'prot-title-error' : undefined}
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('title')}
              />
              {errors.title && (
                <p id="prot-title-error" role="alert" className="text-12 text-destructive">
                  {errors.title.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prot-version" className="text-12 font-medium text-foreground">
                Version
              </Label>
              <Input
                id="prot-version"
                placeholder="1.0"
                className="h-8 text-13 font-mono bg-background border-border rounded-md"
                {...register('version')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prot-abstract" className="text-12 font-medium text-foreground">
              Abstract
            </Label>
            <Textarea
              id="prot-abstract"
              rows={2}
              placeholder="Add a brief abstract"
              className="text-13 bg-background border-border rounded-md resize-none placeholder:text-muted-foreground"
              {...register('abstract')}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-12 font-medium text-foreground">Steps</Label>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => append({ title: '', commandOrAction: '' })}
                className="text-11 cursor-pointer"
              >
                <Plus className="size-3" strokeWidth={1.75} />
                Add step
              </Button>
            </div>

            <div className="space-y-2">
              {fields.map((fieldItem, idx) => (
                <div
                  key={fieldItem.id}
                  className="rounded-md border border-border bg-muted/30 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <Input
                      placeholder="Step title"
                      aria-label="Step title"
                      className="h-8 text-12 bg-background border-border rounded-md placeholder:text-muted-foreground"
                      {...register(`steps.${idx}.title`)}
                    />
                    {fields.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => remove(idx)}
                        aria-label="Remove step"
                        className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <X className="size-3.5 shrink-0" strokeWidth={1.5} />
                      </Button>
                    )}
                  </div>
                  <Input
                    placeholder="Command or instruction"
                    aria-label="Step command"
                    className="h-8 text-11 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                    {...register(`steps.${idx}.commandOrAction`)}
                  />
                </div>
              ))}
            </div>
          </div>

          {rootErrorMessage && (
            <p role="alert" className="text-12 text-destructive">
              {rootErrorMessage}
            </p>
          )}
          </div>

          <DialogFooter className="px-5 pt-2 pb-4 bg-background shrink-0 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isCreating}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isCreating}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
            >
              {isCreating && <Loader2 className="size-3.5 animate-spin" />}
              {isCreating ? 'Creating...' : 'Create Protocol'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
