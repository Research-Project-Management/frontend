'use client';

import React, { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Loader2, Upload, X } from 'lucide-react';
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
import { Progress } from '@/shared/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Textarea } from '@/shared/components/ui/textarea';
import { useArtifactMutationsCoordinator } from '../core/artifact.coordinator';
import { formatBytes } from '../core/artifact.vm';

const createArtifactSchema = z.object({
  kind: z.enum(['dataset', 'checkpoint', 'notebook', 'output']),
  name: z.string().trim().min(1, 'Artifact name is required.').max(255),
  version: z.string(),
  format: z.string(),
  sha256: z.string(),
  description: z.string(),
});

type CreateArtifactValues = z.infer<typeof createArtifactSchema>;

interface CreateArtifactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
}

export function CreateArtifactModal({
  open,
  onOpenChange,
  spaceId,
}: CreateArtifactModalProps) {
  const { createArtifact, isCreating } = useArtifactMutationsCoordinator(spaceId);
  const [file, setFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setFile(null);
      setUploadPct(null);
    }
  }

  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<CreateArtifactValues>({
    resolver: zodResolver(createArtifactSchema),
    defaultValues: {
      kind: 'dataset',
      name: '',
      version: '1.0.0',
      format: '',
      sha256: '',
      description: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      kind: 'dataset',
      name: '',
      version: '1.0.0',
      format: '',
      sha256: '',
      description: '',
    });
  }, [open, reset]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    setFile(picked);
    if (!picked) return;
    const dot = picked.name.lastIndexOf('.');
    const baseName = dot > 0 ? picked.name.slice(0, dot) : picked.name;
    const ext = dot > 0 ? picked.name.slice(dot + 1).toLowerCase() : '';
    if (!getValues('name').trim()) setValue('name', baseName);
    if (ext) setValue('format', ext);
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      setUploadPct(file ? 0 : null);
      await createArtifact(
        {
          kind: values.kind,
          stage: 'staging',
          name: values.name.trim(),
          version: values.version.trim() || '1.0.0',
          format: values.format.trim() || undefined,
          sha256: values.sha256.trim() || undefined,
          description: values.description.trim() || undefined,
        },
        {
          file,
          onProgress: (pct) => setUploadPct(Math.round(pct)),
        },
      );
      onOpenChange(false);
    } catch (err) {
      setUploadPct(null);
      setError('root', {
        message: err instanceof Error ? err.message : 'Failed to register artifact.',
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
          if (isDirty || Boolean(file) || isCreating) e.preventDefault();
        }}
        className="sm:max-w-[480px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Register Artifact
          </DialogTitle>
          <DialogDescription className="sr-only">
            Upload or register a dataset, checkpoint, notebook, or output artifact.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="art-file" className="text-12 font-medium text-foreground">
              File
            </Label>
            {!file ? (
              <label
                htmlFor="art-file"
                className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border bg-muted/30 px-3 text-12 text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors"
              >
                <Upload className="size-4 shrink-0" strokeWidth={1.5} />
                <span>Choose file to upload (auto-fills name & format)</span>
                <input
                  id="art-file"
                  type="file"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-12">
                <div className="min-w-0 truncate">
                  <span className="font-medium text-foreground">{file.name}</span>
                  <span className="ml-2 font-mono text-11 text-muted-foreground">
                    {formatBytes(file.size)}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={isCreating}
                  onClick={() => setFile(null)}
                  aria-label="Remove selected file"
                  className="ml-2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" strokeWidth={1.5} />
                </Button>
              </div>
            )}
            {uploadPct !== null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-11">
                  <span className="text-muted-foreground">Uploading binary</span>
                  <span className="font-mono tabular-nums text-foreground">{uploadPct}%</span>
                </div>
                <Progress value={uploadPct} className="h-1.5 w-full" />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="art-name" className="text-12 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="art-name"
              autoFocus
              placeholder="Enter artifact name"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'art-name-error' : undefined}
              className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              {...register('name')}
            />
            {errors.name && (
              <p id="art-name-error" role="alert" className="text-12 text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 min-w-0">
              <Label htmlFor="art-kind" className="text-12 font-medium text-foreground">
                Kind
              </Label>
              <Controller
                control={control}
                name="kind"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="art-kind"
                      size="sm"
                      className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      <SelectItem value="dataset" className="text-13 rounded-md py-1.5 px-2">
                        Dataset
                      </SelectItem>
                      <SelectItem value="checkpoint" className="text-13 rounded-md py-1.5 px-2">
                        Checkpoint
                      </SelectItem>
                      <SelectItem value="notebook" className="text-13 rounded-md py-1.5 px-2">
                        Notebook
                      </SelectItem>
                      <SelectItem value="output" className="text-13 rounded-md py-1.5 px-2">
                        Output
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <Label htmlFor="art-version" className="text-12 font-medium text-foreground">
                Version
              </Label>
              <Input
                id="art-version"
                placeholder="1.0.0"
                className="h-8 text-13 font-mono bg-background border-border rounded-md"
                {...register('version')}
              />
            </div>
          </div>

          {!file && (
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="art-format" className="text-12 font-medium text-foreground">
                  Format
                </Label>
                <Input
                  id="art-format"
                  placeholder="File format (parquet, csv, pt)"
                  className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                  {...register('format')}
                />
              </div>

              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="art-sha" className="text-12 font-medium text-foreground">
                  SHA-256
                </Label>
                <Input
                  id="art-sha"
                  placeholder="SHA-256 checksum"
                  className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                  {...register('sha256')}
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="art-desc" className="text-12 font-medium text-foreground">
              Description
            </Label>
            <Textarea
              id="art-desc"
              rows={2}
              placeholder="Add a brief description"
              className="text-13 bg-background border-border rounded-md resize-none placeholder:text-muted-foreground"
              {...register('description')}
            />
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
              {isCreating ? 'Registering...' : 'Register Artifact'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
