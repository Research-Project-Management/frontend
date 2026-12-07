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

  const [name, setName] = useState('');
  const [domain, setDomain] = useState<AcmDomainId>('ai-ml');
  const [conclusionStatus, setConclusionStatus] = useState<ConclusionStatus>('open');
  const [conclusionSummary, setConclusionSummary] = useState('');
  const [protocolId, setProtocolId] = useState<string>(NO_PROTOCOL_VALUE);
  const [paperRefId, setPaperRefId] = useState<string>(NO_PAPER_VALUE);
  const [hypothesis, setHypothesis] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editPayload) {
      setName(editPayload.name);
      setDomain(editPayload.domain ?? 'ai-ml');
      setConclusionStatus(editPayload.conclusionStatus ?? 'open');
      setConclusionSummary(editPayload.conclusionSummary ?? '');
      setProtocolId(editPayload.protocolId ?? NO_PROTOCOL_VALUE);
      setPaperRefId(editPayload.paperRefId ?? NO_PAPER_VALUE);
      setHypothesis(editPayload.hypothesis ?? '');
    } else {
      setName('');
      setDomain('ai-ml');
      setConclusionStatus('open');
      setConclusionSummary('');
      setProtocolId(NO_PROTOCOL_VALUE);
      setPaperRefId(NO_PAPER_VALUE);
      setHypothesis('');
    }
  }, [open, editPayload]);

  const isDirty = isEdit
    ? name !== (editPayload?.name ?? '') ||
      domain !== (editPayload?.domain ?? 'ai-ml') ||
      conclusionStatus !== (editPayload?.conclusionStatus ?? 'open') ||
      conclusionSummary !== (editPayload?.conclusionSummary ?? '') ||
      protocolId !== (editPayload?.protocolId ?? NO_PROTOCOL_VALUE) ||
      paperRefId !== (editPayload?.paperRefId ?? NO_PAPER_VALUE) ||
      hypothesis !== (editPayload?.hypothesis ?? '')
    : Boolean(
        name.trim() ||
          hypothesis.trim() ||
          protocolId !== NO_PROTOCOL_VALUE ||
          paperRefId !== NO_PAPER_VALUE,
      );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Group name is required.');
      return;
    }

    const chosenProtocol = protocolId === NO_PROTOCOL_VALUE ? null : protocolId;
    const chosenPaper = paperRefId === NO_PAPER_VALUE ? null : paperRefId;

    try {
      if (editPayload) {
        await updateGroup({
          id: editPayload.groupId,
          body: {
            name: cleanName,
            domain,
            hypothesis: hypothesis.trim() || null,
            conclusionStatus,
            conclusionSummary: conclusionSummary.trim() || null,
            protocolId: chosenProtocol,
            paperRefId: chosenPaper,
          },
        });
      } else {
        await createGroup({
          code: deriveGroupCode(cleanName, groups),
          name: cleanName,
          domain,
          hypothesis: hypothesis.trim() || undefined,
          protocolId: chosenProtocol ?? undefined,
          paperRefId: chosenPaper ?? undefined,
        });
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save group.');
    }
  };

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
        className="sm:max-w-[480px] p-6 bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader>
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            {isEdit ? 'Edit Group' : 'New Group'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {isEdit
              ? 'Update experiment group name, domain, and hypothesis.'
              : 'Create an experiment group to organize runs and sweeps.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="exp-group-name" className="text-11 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="exp-group-name"
              autoFocus
              onFocus={(e) => {
                if (isEdit) e.target.select();
              }}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter group name"
              className="h-8 text-13 text-foreground bg-background hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring rounded-md border-border placeholder:text-muted-foreground"
              required
            />
          </div>

          <div className={isEdit ? 'grid grid-cols-2 gap-3' : undefined}>
            <div className="space-y-1.5">
              <Label htmlFor="exp-group-domain" className="text-11 font-medium text-foreground">
                Domain
              </Label>
              <Select value={domain} onValueChange={(v) => setDomain(v as AcmDomainId)}>
                <SelectTrigger
                  id="exp-group-domain"
                  size="sm"
                  className="w-full text-13 text-foreground justify-between rounded-md border-border bg-background hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring cursor-pointer"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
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
            </div>

            {isEdit && (
              <div className="space-y-1.5">
                <Label htmlFor="exp-group-conclusion" className="text-11 font-medium text-foreground">
                  Conclusion
                </Label>
                <Select
                  value={conclusionStatus}
                  onValueChange={(v) => setConclusionStatus(v as ConclusionStatus)}
                >
                  <SelectTrigger
                    id="exp-group-conclusion"
                    size="sm"
                    className="w-full text-13 text-foreground justify-between rounded-md border-border bg-background cursor-pointer"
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
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exp-group-hypothesis" className="text-11 font-medium text-foreground">
              Hypothesis
            </Label>
            <Textarea
              id="exp-group-hypothesis"
              rows={2}
              value={hypothesis}
              onChange={(e) => setHypothesis(e.target.value)}
              placeholder="Enter research hypothesis"
              className="text-13 bg-background border-border rounded-md resize-none placeholder:text-muted-foreground"
            />
          </div>

          {isEdit && (
            <div className="space-y-1.5">
              <Label
                htmlFor="exp-group-conclusion-summary"
                className="text-11 font-medium text-foreground"
              >
                Conclusion Summary
              </Label>
              <Textarea
                id="exp-group-conclusion-summary"
                rows={2}
                value={conclusionSummary}
                onChange={(e) => setConclusionSummary(e.target.value)}
                placeholder="Summarize empirical findings"
                className="text-13 bg-background border-border rounded-md resize-none placeholder:text-muted-foreground"
              />
            </div>
          )}

          {protocols.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="exp-group-protocol" className="text-11 font-medium text-foreground">
                Protocol
              </Label>
              <Select value={protocolId} onValueChange={setProtocolId}>
                <SelectTrigger
                  id="exp-group-protocol"
                  size="sm"
                  className="w-full text-13 text-foreground justify-between rounded-md border-border bg-background cursor-pointer"
                >
                  <SelectValue placeholder="No linked protocol" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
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
            </div>
          )}

          {papers.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="exp-group-paper" className="text-11 font-medium text-foreground">
                Reference Paper
              </Label>
              <Select value={paperRefId} onValueChange={setPaperRefId}>
                <SelectTrigger
                  id="exp-group-paper"
                  size="sm"
                  className="w-full text-13 text-foreground justify-between rounded-md border-border bg-background cursor-pointer"
                >
                  <SelectValue placeholder="No linked paper" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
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
            </div>
          )}

          {error && (
            <p role="alert" className="text-12 text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
            >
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
