'use client';

/**
 * EquationModal.tsx
 *
 * AI-assisted LaTeX equation insertion dialog with text prompt,
 * optional formula image upload / drag-and-drop, and live KaTeX preview.
 */

import React, { useMemo, useState, useRef, useEffect, useCallback } from 'react';
import { Loader2, Upload, X } from 'lucide-react';
import katex from 'katex';
import { aiNotify } from '@/features/ai/engine/notify';
import { resolveEditorScope } from '@/features/editor/core/coordinator/editor-scope';
import { pagesService } from '@/features/editor/core/sdk';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { Textarea } from '@/shared/components/ui/textarea';

export interface EquationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: (latexCode: string) => void;
  pageId?: string | null;
  spaceId?: string | null;
}

const ALLOWED_EQUATION_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function stripEquationEnv(latex: string): string {
  let cleaned = latex.trim();
  const envMatch = cleaned.match(
    /^\\begin\{(?:equation|displaymath|math)\*?\}\s*([\s\S]*?)\s*\\end\{(?:equation|displaymath|math)\*?\}$/,
  );
  if (envMatch) {
    cleaned = envMatch[1].trim();
  } else if (cleaned.startsWith('\\[') && cleaned.endsWith('\\]')) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (cleaned.startsWith('$$') && cleaned.endsWith('$$') && cleaned.length >= 4) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (
    cleaned.startsWith('$') &&
    cleaned.endsWith('$') &&
    !cleaned.startsWith('$$') &&
    cleaned.length >= 2
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  cleaned = cleaned
    .replace(/\\begin\{align\*?\}/g, '\\begin{aligned}')
    .replace(/\\end\{align\*?\}/g, '\\end{aligned}')
    .replace(/\\begin\{gather\*?\}/g, '\\begin{gathered}')
    .replace(/\\end\{gather\*?\}/g, '\\end{gathered}')
    .replace(/\\label\{[^}]*\}/g, '')
    .trim();

  return cleaned;
}

export function EquationModal({
  open,
  onOpenChange,
  onInsert,
  pageId,
  spaceId,
}: EquationModalProps) {
  const [prompt, setPrompt] = useState('');
  const [latex, setLatex] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [image, setImage] = useState<{ file: File; previewUrl: string } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setPrompt('');
      setLatex('');
      setIsDragOver(false);
      setImage(null);
    }
  }

  const clearImage = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setImage(null);
  }, []);

  useEffect(() => {
    if (!open && previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const handleImagePick = (file: File | null | undefined) => {
    if (!file) return;
    if (!ALLOWED_EQUATION_IMAGE_MIMES.has(file.type)) {
      aiNotify.invalidImage();
      return;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const previewUrl = URL.createObjectURL(file);
    previewUrlRef.current = previewUrl;
    setImage({ file, previewUrl });
  };

  const generationRef = useRef(0);

  const handleGenerate = useCallback(async () => {
    if ((!prompt.trim() && !image) || isGenerating) return;
    const requestId = ++generationRef.current;
    setIsGenerating(true);
    try {
      const scope = resolveEditorScope({ pageId, spaceId });
      const equation = await pagesService.ai.generateLatexEquation(prompt.trim(), {
        spaceId: scope.spaceId || scope.routeSpaceParam,
        pageId: scope.rootPageId || undefined,
        image: image?.file ?? null,
      });
      if (requestId !== generationRef.current) return;
      if (!equation) {
        aiNotify.error('No equation returned — try rephrasing', undefined, 'ai-equation-gen');
        return;
      }
      setLatex(equation);
    } catch (err: unknown) {
      if (requestId !== generationRef.current) return;
      aiNotify.error('Equation generation failed', err, 'ai-equation-gen');
    } finally {
      if (requestId === generationRef.current) setIsGenerating(false);
    }
  }, [prompt, image, isGenerating, pageId, spaceId]);

  const previewHtml = useMemo(() => {
    if (!latex.trim()) return '';
    try {
      return katex.renderToString(stripEquationEnv(latex.trim()), {
        displayMode: true,
        throwOnError: false,
      });
    } catch (_err) {
      // Return empty preview for incomplete LaTeX expressions
      return '';
    }
  }, [latex]);

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        generationRef.current += 1; // discard any in-flight generation
        setIsGenerating(false);
        setPrompt('');
        setLatex('');
        setIsDragOver(false);
        clearImage();
      }
      onOpenChange(nextOpen);
    },
    [clearImage, onOpenChange],
  );

  const handleInsert = () => {
    if (!latex.trim()) return;
    onInsert(`${latex.trim()}\n`);
    handleDialogOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-xl max-h-[90vh] flex flex-col p-5 gap-3 text-xs bg-background border border-border shadow-raised-200 rounded-md">
        <DialogHeader className="pb-1">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Create equation
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 min-h-0 overflow-y-auto pr-0.5">
          <Textarea
            id="equation-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void handleGenerate();
              }
            }}
            aria-label="Describe equation"
            placeholder="Describe an equation... (Ctrl+Enter)"
            rows={3}
            className="field-sizing-fixed min-h-0 block text-[length:inherit] dark:bg-background w-full p-2.5 text-xs rounded-md border border-border bg-background resize-none outline-none focus:ring-1 focus:ring-ai focus:border-ai/40"
          />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleImagePick(e.target.files?.[0])}
          />

          {image ? (
            <div className="flex items-center justify-between gap-3 p-2.5 border border-border rounded-md bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={image.previewUrl}
                  alt={image.file.name}
                  className="size-11 rounded-sm object-cover border border-border shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{image.file.name}</p>
                  <p className="text-11 text-muted-foreground">
                    {Math.max(1, Math.round(image.file.size / 1024))} KB
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearImage}
                className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                aria-label="Remove uploaded image"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={(e) => {
                if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
                  setIsDragOver(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                handleImagePick(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                'w-full flex items-center justify-center gap-2 p-3 rounded-md border border-dashed transition-colors cursor-pointer text-xs text-muted-foreground',
                isDragOver
                  ? 'border-ai bg-ai/10 text-foreground'
                  : 'border-border bg-muted/15 hover:bg-muted/30 hover:text-foreground',
              )}
            >
              <Upload className="size-3.5" />
              <span>Drop formula image or click to upload</span>
            </button>
          )}

          {latex && (
            <div className="space-y-2">
              <div
                data-testid="equation-preview"
                className="p-3 border border-border rounded-md bg-muted/20 overflow-x-auto"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
              <Textarea
                value={latex}
                onChange={(e) => setLatex(e.target.value)}
                aria-label="Generated LaTeX source"
                rows={3}
                className="field-sizing-fixed min-h-0 block text-[length:inherit] dark:bg-background w-full p-2 text-xs font-mono rounded-md border border-border bg-background resize-none outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          )}
        </div>

        <DialogFooter className="flex items-center justify-between sm:justify-between gap-2 pt-1 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={() => void handleGenerate()}
            disabled={isGenerating || (!prompt.trim() && !image)}
            className="h-8 px-3 text-xs bg-ai text-ai-foreground hover:bg-ai-hover font-medium cursor-pointer gap-1.5 shadow-none"
          >
            {isGenerating && (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
            )}
            <span>{isGenerating ? 'Generating...' : latex ? 'Regenerate' : 'Generate'}</span>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleDialogOpenChange(false)}
              className="h-8 text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleInsert}
              disabled={!latex.trim()}
              className="h-8 px-3 text-xs cursor-pointer"
            >
              Insert
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
