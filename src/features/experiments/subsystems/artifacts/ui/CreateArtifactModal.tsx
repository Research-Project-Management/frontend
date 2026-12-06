'use client';

import React, { useEffect, useState } from 'react';
import { Upload, X } from 'lucide-react';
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
import type { ArtifactKind } from '../types/artifact.types';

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

  const [kind, setKind] = useState<ArtifactKind>('dataset');
  const [name, setName] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [format, setFormat] = useState('');
  const [sha256, setSha256] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setKind('dataset');
    setName('');
    setVersion('1.0.0');
    setFormat('');
    setSha256('');
    setDescription('');
    setFile(null);
    setUploadPct(null);
  }, [open]);

  const isDirty = Boolean(
    name.trim() || file || format.trim() || sha256.trim() || description.trim(),
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    setFile(picked);
    if (!picked) return;
    const dot = picked.name.lastIndexOf('.');
    const baseName = dot > 0 ? picked.name.slice(0, dot) : picked.name;
    const ext = dot > 0 ? picked.name.slice(dot + 1).toLowerCase() : '';
    if (!name.trim()) setName(baseName);
    if (ext) setFormat(ext);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Artifact name is required.');
      return;
    }

    try {
      setUploadPct(file ? 0 : null);
      await createArtifact(
        {
          kind,
          stage: 'staging',
          name: name.trim(),
          version: version.trim() || '1.0.0',
          format: format.trim() || undefined,
          sha256: sha256.trim() || undefined,
          description: description.trim() || undefined,
        },
        {
          file,
          onProgress: (pct) => setUploadPct(Math.round(pct)),
        },
      );
      onOpenChange(false);
    } catch (err) {
      setUploadPct(null);
      setError(err instanceof Error ? err.message : 'Failed to register artifact.');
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
        className="sm:max-w-[480px] p-6 bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader>
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Register Artifact
          </DialogTitle>
          <DialogDescription className="sr-only">
            Upload or register a dataset, checkpoint, notebook, or output artifact.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="art-name" className="text-11 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="art-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter artifact name"
              className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="art-kind" className="text-11 font-medium text-foreground">
                Kind
              </Label>
              <Select value={kind} onValueChange={(v) => setKind(v as ArtifactKind)}>
                <SelectTrigger
                  id="art-kind"
                  className="w-full h-8 text-13 bg-background border-border rounded-md cursor-pointer"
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
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="art-version" className="text-11 font-medium text-foreground">
                Version
              </Label>
              <Input
                id="art-version"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.0.0"
                className="h-8 text-13 font-mono bg-background border-border rounded-md"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="art-file" className="text-11 font-medium text-foreground">
              File
            </Label>
            {!file ? (
              <label
                htmlFor="art-file"
                className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border bg-muted/30 px-3 text-12 text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors"
              >
                <Upload className="size-4 shrink-0" strokeWidth={1.5} />
                <span>Choose file to upload</span>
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
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => setFile(null)}
                  aria-label="Remove selected file"
                  className="ml-2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}
            {uploadPct !== null && (
              <p className="font-mono text-11 text-primary">
                Uploading binary: {uploadPct}%
              </p>
            )}
          </div>

          {!file && (
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="art-format" className="text-11 font-medium text-foreground">
                  Format <span className="font-normal text-muted-foreground">(opt.)</span>
                </Label>
                <Input
                  id="art-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  placeholder="File format (parquet, csv, pt)"
                  className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                />
              </div>

              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="art-sha" className="text-11 font-medium text-foreground">
                  SHA-256
                </Label>
                <Input
                  id="art-sha"
                  value={sha256}
                  onChange={(e) => setSha256(e.target.value)}
                  placeholder="SHA-256 checksum"
                  className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="art-desc" className="text-11 font-medium text-foreground">
              Description
            </Label>
            <Textarea
              id="art-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add a brief description"
              className="text-13 bg-background border-border rounded-md resize-none placeholder:text-muted-foreground"
            />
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
              {isCreating ? 'Registering...' : 'Register Artifact'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
