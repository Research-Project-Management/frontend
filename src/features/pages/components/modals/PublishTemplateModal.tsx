'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  pagesService,
  TEMPLATE_CATEGORY_LABELS,
  type TemplateCategory,
} from '@/features/editor/sdk/pages.service';
import type { Page } from '@/features/pages/types/page.types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/shared/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

const CATEGORIES: TemplateCategory[] = [
  'journal',
  'conference',
  'thesis',
  'report',
  'presentation',
  'book',
  'assignment',
  'cv',
  'letter',
  'poster',
  'other',
];

function isTemplateCategory(val: string): val is TemplateCategory {
  return (CATEGORIES as readonly string[]).includes(val);
}

interface PublishTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pages: Page[];
  isProjectMode: boolean;
}

export function PublishTemplateModal({
  open,
  onOpenChange,
  pages,
  isProjectMode,
}: PublishTemplateModalProps) {
  const queryClient = useQueryClient();
  const [sourcePageId, setSourcePageId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TemplateCategory>('other');

  const activePages = pages.filter((p) => p.status !== 'archived');

  const publishMutation = useMutation({
    mutationFn: () =>
      pagesService.templates.publish({
        pageId: sourcePageId,
        name: name.trim(),
        description: description.trim() || undefined,
        category,
        scope: isProjectMode ? 'project' : 'personal',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pages', 'templates'] });
      toast.success('Template created', { id: 'template-action' });
      setSourcePageId('');
      setName('');
      setDescription('');
      onOpenChange(false);
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to create template', {
        id: 'template-action',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourcePageId || !name.trim()) return;
    publishMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px] rounded-md p-5 gap-4 shadow-raised-200 border-border/80">
        <DialogHeader className="pb-1">
          <DialogTitle className="text-16 font-semibold tracking-tight text-foreground">
            {isProjectMode ? 'New project template' : 'New personal template'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Publish an existing page as a reusable template.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 py-1">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tpl-name" className="text-12 font-medium text-foreground">
              Template name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter template name"
              className="h-9 w-full text-13 rounded-md shadow-none focus-visible:ring-1 focus-visible:ring-ring"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5 min-w-0">
              <Label htmlFor="tpl-source" className="text-12 font-medium text-foreground">
                Copy from page <span className="text-destructive">*</span>
              </Label>
              <Select
                value={sourcePageId}
                onValueChange={(id) => {
                  setSourcePageId(id);
                  if (!name.trim()) {
                    const found = activePages.find((p) => p.id === id);
                    if (found?.title) setName(found.title);
                  }
                }}
              >
                <SelectTrigger
                  id="tpl-source"
                  className="h-9 w-full text-13 rounded-md shadow-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <SelectValue placeholder="Choose a page" />
                </SelectTrigger>
                <SelectContent>
                  {activePages.length === 0 ? (
                    <div className="px-2 py-2 text-12 text-muted-foreground">
                      No active pages available
                    </div>
                  ) : (
                    activePages.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="text-13">
                        {p.title || 'Untitled'}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <Label htmlFor="tpl-category" className="text-12 font-medium text-foreground">
                Category
              </Label>
              <Select
                value={category}
                onValueChange={(val) => {
                  if (isTemplateCategory(val)) setCategory(val);
                }}
              >
                <SelectTrigger
                  id="tpl-category"
                  className="h-9 w-full text-13 rounded-md shadow-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="w-[var(--radix-select-trigger-width)] [&_[data-radix-select-viewport]]:max-h-none">
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat} className="text-13">
                      {TEMPLATE_CATEGORY_LABELS[cat]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tpl-desc" className="text-12 font-medium text-foreground">
              Description
            </Label>
            <Input
              id="tpl-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add a brief description"
              className="h-9 w-full text-13 rounded-md shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-12 rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!sourcePageId || !name.trim() || publishMutation.isPending}
              className="h-8 text-12 rounded-md cursor-pointer gap-1.5"
            >
              {publishMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
              Create template
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
