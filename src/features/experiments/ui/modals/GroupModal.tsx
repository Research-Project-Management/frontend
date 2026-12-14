'use client';

import React, { useEffect, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Loader2 } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Textarea } from '@/shared/components/ui/textarea';
import {
  useExperimentLibraryPapersCoordinator,
  useGroupMutationsCoordinator,
} from '../../core/coordinator/group.coordinator';
import { deriveGroupCode } from '../../core/view-models/group.vm';
import { ACM_DOMAIN_PRESETS } from '../../core/view-models/run.vm';
import type { ProtocolItem } from '../../subsystems/reproducibility/types/repro.types';
import type { ConclusionStatus, ExperimentItem } from '../../types/group.types';
import type { AcmDomainId } from '../../types/run.types';

const NO_PROTOCOL_VALUE = '__none__';
const NO_PAPER_VALUE = '__none__';

const groupFormSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required.').max(255),
  domain: z.enum(['ai-ml', 'systems', 'networks', 'databases', 'security', 'software-eng']),
  conclusionStatus: z.enum(['open', 'validated', 'refuted', 'inconclusive']),
  conclusionSummary: z.string(),
  protocolId: z.string(),
  paperRefId: z.string(),
  hypothesis: z.string(),
});

type GroupFormValues = z.infer<typeof groupFormSchema>;

interface GroupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  groups: ExperimentItem[];
  protocols?: ProtocolItem[];
  editPayload?: {
    groupId: string;
    code: string;
    name: string;
    domain?: AcmDomainId;
    hypothesis: string | null;
    conclusionStatus?: ConclusionStatus;
    conclusionSummary?: string | null;
    protocolId?: string | null;
    paperRefId?: string | null;
  };
}

export function GroupModal({
  open,
  onOpenChange,
  spaceId,
  groups,
  protocols = [],
  editPayload,
}: GroupModalProps) {
  const isEdit = Boolean(editPayload);
  const { createGroup, isCreating, updateGroup, isUpdating } =
    useGroupMutationsCoordinator(spaceId);
  const { papers } = useExperimentLibraryPapersCoordinator(spaceId, open);
  const isPending = isCreating || isUpdating;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    defaultValues: {
      name: '',
      domain: 'ai-ml',
      conclusionStatus: 'open',
      conclusionSummary: '',
      protocolId: NO_PROTOCOL_VALUE,
      paperRefId: NO_PAPER_VALUE,
      hypothesis: '',
    },
  });

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      if (editPayload) {
        reset({
          name: editPayload.name,
          domain: editPayload.domain ?? 'ai-ml',
          conclusionStatus: editPayload.conclusionStatus ?? 'open',
          conclusionSummary: editPayload.conclusionSummary ?? '',
          protocolId: editPayload.protocolId ?? NO_PROTOCOL_VALUE,
          paperRefId: editPayload.paperRefId ?? NO_PAPER_VALUE,
          hypothesis: editPayload.hypothesis ?? '',
        });
      } else {
        reset({
          name: '',
          domain: 'ai-ml',
          conclusionStatus: 'open',
          conclusionSummary: '',
          protocolId: NO_PROTOCOL_VALUE,
          paperRefId: NO_PAPER_VALUE,
          hypothesis: '',
        });
      }
    }
    wasOpenRef.current = open;
  }, [open, editPayload, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const cleanName = values.name.trim();
    const chosenProtocol =
      values.protocolId === NO_PROTOCOL_VALUE ? null : values.protocolId;
    const chosenPaper =
      values.paperRefId === NO_PAPER_VALUE ? null : values.paperRefId;

    try {
      if (editPayload) {
        await updateGroup({
          id: editPayload.groupId,
          silentError: true,
          body: {
            name: cleanName,
            domain: values.domain,
            hypothesis: values.hypothesis.trim() || null,
            conclusionStatus: values.conclusionStatus,
            conclusionSummary: values.conclusionSummary.trim() || null,
            protocolId: chosenProtocol,
            paperRefId: chosenPaper,
          },
        });
      } else {
        await createGroup({
          code: deriveGroupCode(cleanName, groups),
          name: cleanName,
          domain: values.domain,
          hypothesis: values.hypothesis.trim() || undefined,
          protocolId: chosenProtocol ?? undefined,
          paperRefId: chosenPaper ?? undefined,
        });
      }
      onOpenChange(false);
    } catch (err) {
      setError('root', {
        message: err instanceof Error ? err.message : 'Unable to save group.',
      });
    }
  });

  const rootErrorMessage = errors.root?.message ?? null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          if (isDirty || isPending) e.preventDefault();
        }}
        className="sm:max-w-[480px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            {isEdit ? 'Edit Group' : 'New Group'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {isEdit
              ? 'Update experiment group name, domain, and hypothesis.'
              : 'Create an experiment group to organize runs and sweeps.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="exp-group-name" className="text-12 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="exp-group-name"
              autoFocus
              onFocus={(e) => {
                if (isEdit) e.target.select();
              }}
              placeholder="Enter group name"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'exp-group-name-error' : undefined}
              className="h-8 text-13 text-foreground bg-background hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring rounded-md border-border placeholder:text-muted-foreground"
              {...register('name')}
            />
            {errors.name && (
              <p id="exp-group-name-error" role="alert" className="text-12 text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className={isEdit ? 'grid grid-cols-2 gap-3' : undefined}>
            <div className="space-y-1.5 min-w-0">
              <Label htmlFor="exp-group-domain" className="text-12 font-medium text-foreground">
                Domain
              </Label>
              <Controller
                control={control}
                name="domain"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="exp-group-domain"
                      size="sm"
                      className="w-full text-13 text-foreground justify-between rounded-md border-border bg-background hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring cursor-pointer"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="w-[var(--radix-select-trigger-width)] max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      {ACM_DOMAIN_PRESETS.map((preset) => (
                        <SelectItem
                          key={preset.id}
                          value={preset.id}
                          className="rounded-md text-13 py-1.5 px-2"
                        >
                          {preset.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            {isEdit && (
              <div className="space-y-1.5 min-w-0">
                <Label htmlFor="exp-group-conclusion" className="text-12 font-medium text-foreground">
                  Conclusion
                </Label>
                <Controller
                  control={control}
                  name="conclusionStatus"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="exp-group-conclusion"
                        size="sm"
                        className="w-full text-13 text-foreground justify-between rounded-md border-border bg-background hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring cursor-pointer"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                      >
                        <SelectItem value="open" className="text-13 rounded-md py-1.5 px-2">
                          Open
                        </SelectItem>
                        <SelectItem value="validated" className="text-13 rounded-md py-1.5 px-2">
                          Validated
                        </SelectItem>
                        <SelectItem value="refuted" className="text-13 rounded-md py-1.5 px-2">
                          Refuted
                        </SelectItem>
                        <SelectItem value="inconclusive" className="text-13 rounded-md py-1.5 px-2">
                          Inconclusive
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exp-group-hypothesis" className="text-12 font-medium text-foreground">
              Hypothesis
            </Label>
            <Textarea
              id="exp-group-hypothesis"
              rows={2}
              placeholder="Enter research hypothesis"
              className="text-13 bg-background border-border rounded-md resize-none placeholder:text-muted-foreground"
              {...register('hypothesis')}
            />
          </div>

          {isEdit && (
            <div className="space-y-1.5">
              <Label
                htmlFor="exp-group-conclusion-summary"
                className="text-12 font-medium text-foreground"
              >
                Conclusion Summary
              </Label>
              <Textarea
                id="exp-group-conclusion-summary"
                rows={2}
                placeholder="Summarize empirical findings"
                className="text-13 bg-background border-border rounded-md resize-none placeholder:text-muted-foreground"
                {...register('conclusionSummary')}
              />
            </div>
          )}

          {(protocols.length > 0 || Boolean(editPayload?.protocolId)) && (
            <div className="space-y-1.5">
              <Label htmlFor="exp-group-protocol" className="text-12 font-medium text-foreground">
                Protocol
              </Label>
              <Controller
                control={control}
                name="protocolId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="exp-group-protocol"
                      size="sm"
                      className="w-full text-13 text-foreground justify-between rounded-md border-border bg-background hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring cursor-pointer"
                    >
                      <SelectValue placeholder="No linked protocol" />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="w-[var(--radix-select-trigger-width)] max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      <SelectItem value={NO_PROTOCOL_VALUE} className="text-13 rounded-md py-1.5 px-2">
                        None
                      </SelectItem>
                      {protocols.map((p) => (
                        <SelectItem key={p.id} value={p.id} className="text-13 rounded-md py-1.5 px-2">
                          {p.title} (v{p.version.replace(/^v/, '')})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          )}

          {(papers.length > 0 || Boolean(editPayload?.paperRefId)) && (
            <div className="space-y-1.5">
              <Label htmlFor="exp-group-paper" className="text-12 font-medium text-foreground">
                Reference Paper
              </Label>
              <Controller
                control={control}
                name="paperRefId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="exp-group-paper"
                      size="sm"
                      className="w-full text-13 text-foreground justify-between rounded-md border-border bg-background hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring cursor-pointer"
                    >
                      <SelectValue placeholder="No linked paper" />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="w-[var(--radix-select-trigger-width)] max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      <SelectItem value={NO_PAPER_VALUE} className="text-13 rounded-md py-1.5 px-2">
                        None
                      </SelectItem>
                      {papers.map((paper) => (
                        <SelectItem
                          key={paper.id}
                          value={paper.id}
                          className="text-13 rounded-md py-1.5 px-2"
                        >
                          {paper.title}
                          {paper.year ? ` (${paper.year})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          )}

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
              disabled={isPending}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
            >
              {isPending && <Loader2 className="size-3.5 animate-spin" />}
              {isPending
                ? isEdit
                  ? 'Saving...'
                  : 'Creating...'
                : isEdit
                  ? 'Save Changes'
                  : 'Create Group'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
