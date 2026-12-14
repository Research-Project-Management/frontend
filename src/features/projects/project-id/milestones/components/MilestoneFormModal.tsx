'use client';

import React, { useEffect, useState } from 'react';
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
import { SingleDatePopover } from '@/shared/components/ui/single-date-popover';
import { formatLocalDateKey } from '@/shared/utils/format';
import type {
  CreateMilestoneInput,
  Milestone,
  UpdateMilestoneInput,
} from '../types/milestone.types';

interface MilestoneFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMilestone?: Milestone | null;
  isSubmitting?: boolean;
  onSubmit: (payload: CreateMilestoneInput | UpdateMilestoneInput) => void;
}

export function MilestoneFormModal({
  open,
  onOpenChange,
  initialMilestone,
  isSubmitting = false,
  onSubmit,
}: MilestoneFormModalProps) {
  const isEditing = Boolean(initialMilestone);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [dateOpen, setDateOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialMilestone) {
      setName(initialMilestone.name || '');
      setDescription(initialMilestone.description || '');
      setTargetDate(
        initialMilestone.targetDate
          ? formatLocalDateKey(initialMilestone.targetDate)
          : '',
      );
    } else {
      setName('');
      setDescription('');
      setTargetDate('');
    }
  }, [open, initialMilestone]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || isSubmitting) return;

    onSubmit({
      name: cleanName,
      description: description.trim(),
      targetDate: targetDate || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 pt-4 pb-2">
          <DialogTitle className="text-14 font-semibold">
            {isEditing ? 'Edit milestone' : 'New milestone'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {isEditing
              ? 'Update milestone name, description, and target date'
              : 'Create a new milestone with an optional target date'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-3 space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="milestone-name" className="text-12 font-medium">
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="milestone-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={150}
                placeholder="e.g., Proposal Submission"
                autoFocus
                className="h-8 text-13"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="milestone-desc" className="text-12 font-medium">
                Description
              </Label>
              <Textarea
                id="milestone-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a short description..."
                rows={3}
                className="text-13 resize-none min-h-[76px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-12 font-medium">Target date</Label>
              <div>
                <SingleDatePopover
                  open={dateOpen}
                  onOpenChange={setDateOpen}
                  date={targetDate}
                  onSelectDate={setTargetDate}
                  label="Target date"
                  actionBtnClass="h-8 text-12"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="px-5 pt-2 pb-4 flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-12"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!name.trim() || isSubmitting}
              className="h-8 text-12"
            >
              {isEditing ? 'Save' : 'Create'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
