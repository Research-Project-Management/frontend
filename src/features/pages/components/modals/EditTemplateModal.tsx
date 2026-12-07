'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  pagesService,
  type TemplateCategory,
  type TemplateSummary,
} from '@/features/editor/sdk/pages.service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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

export interface EditTemplateModalProps {
  template: TemplateSummary | null;
  onOpenChange: (open: boolean) => void;
}

export function EditTemplateModal({
  template,
  onOpenChange,
}: EditTemplateModalProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TemplateCategory>('journal');

  useEffect(() => {
    if (template) {
      setName(template.name);
      setDescription(template.description ?? '');
      setCategory(template.category);
    }
  }, [template]);

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!template) throw new Error('No template selected');
      return pagesService.templates.update(template.id, {
        name: name.trim(),
        description: description.trim(),
        category,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pages', 'templates'] });
      toast.success('Template updated', { id: 'template-action' });
      onOpenChange(false);
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to update template', {
        id: 'template-action',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!template || !name.trim()) return;
    updateMutation.mutate();
  };

  return (
    <Dialog open={Boolean(template)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px] rounded-md p-5 gap-4 shadow-raised-200 border-border/80">
        <DialogHeader className="pb-1">
          <DialogTitle className="text-16 font-semibold tracking-tight text-foreground">
            Edit template
          </DialogTitle>
          <DialogDescription className="sr-only">
            Update custom template name, category, and description.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 py-1">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-tpl-name" className="text-12 font-medium text-foreground">
              Template name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="edit-tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter template name"
              className="h-9 w-full text-13 rounded-md shadow-none focus-visible:ring-1 focus-visible:ring-ring"
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-tpl-category" className="text-12 font-medium text-foreground">
              Category
            </Label>
            <Select
              value={category}
              onValueChange={(val) => setCategory(val as TemplateCategory)}
            >
              <SelectTrigger
                id="edit-tpl-category"
                className="h-9 w-full text-13 rounded-md shadow-none capitalize focus-visible:ring-1 focus-visible:ring-ring"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat} className="text-13 capitalize">
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-tpl-desc" className="text-12 font-medium text-foreground">
              Description
            </Label>
            <Input
              id="edit-tpl-desc"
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
              className="h-8 text-12 rounded-md shadow-none cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!name.trim() || updateMutation.isPending}
              className="h-8 text-12 rounded-md shadow-none cursor-pointer gap-1.5"
            >
              {updateMutation.isPending && (
                <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />
              )}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
