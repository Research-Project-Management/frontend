'use client';

import React, { useEffect, useState } from 'react';
import { Folder } from 'lucide-react';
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
import { useGroupMutationsCoordinator } from '../../../core/coordinator/group.coordinator';
import { deriveGroupCode } from '../../../core/view-models/group.vm';
import type { ExperimentItem } from '../../../types/group.types';
import { useSweepMutationsCoordinator } from '../core/sweep.coordinator';
import type {
  MetricDirection,
  SearchParameterSpec,
  SecondaryObjectiveSpec,
  SweepMethod,
} from '../types/sweep.types';
import { SweepSearchSpaceSection } from './SweepSearchSpaceSection';

interface CreateSweepModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  groups: ExperimentItem[];
  defaultGroupId?: string;
}

export function CreateSweepModal({
  open,
  onOpenChange,
  spaceId,
  groups,
  defaultGroupId,
}: CreateSweepModalProps) {
  const { createSweep, isCreating } = useSweepMutationsCoordinator(spaceId);
  const { createGroup, isCreating: isCreatingGroup } = useGroupMutationsCoordinator(spaceId);
  const isPending = isCreating || isCreatingGroup;

  const [experimentId, setExperimentId] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [name, setName] = useState('');
  const [method, setMethod] = useState<SweepMethod>('bayesian');
  const [objectiveKey, setObjectiveKey] = useState('');
  const [objectiveDirection, setObjectiveDirection] = useState<MetricDirection>('maximize');
  const [maxTrials, setMaxTrials] = useState('24');
  const [enableAsha, setEnableAsha] = useState(true);
  const [searchSpace, setSearchSpace] = useState<Record<string, SearchParameterSpec>>({});
  const [secondaryObjectives, setSecondaryObjectives] = useState<SecondaryObjectiveSpec[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setExperimentId(defaultGroupId || groups[0]?.id || '');
    setNewGroupName('');
    setName('');
    setMethod('bayesian');
    setObjectiveKey('');
    setObjectiveDirection('maximize');
    setMaxTrials('24');
    setEnableAsha(true);
    setSearchSpace({});
    setSecondaryObjectives([]);
  }, [open, defaultGroupId, groups]);

  const isDirty = Boolean(name.trim() || objectiveKey.trim() || newGroupName.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !objectiveKey.trim()) {
      setError('Sweep name and objective metric are required.');
      return;
    }
    if (groups.length === 0 && !newGroupName.trim()) {
      setError('Group name is required.');
      return;
    }

    try {
      let targetExpId = experimentId;
      if (!targetExpId) {
        const groupTitle = newGroupName.trim();
        const grp = await createGroup({
          code: deriveGroupCode(groupTitle, groups),
          name: groupTitle,
        });
        targetExpId = grp.id;
      }

      const parsedMax = Number(maxTrials);
      await createSweep({
        experimentId: targetExpId,
        name: name.trim(),
        method,
        objectiveKey: objectiveKey.trim(),
        objectiveDirection,
        ...(Number.isFinite(parsedMax) && parsedMax >= 1
          ? { maxTrials: Math.round(parsedMax) }
          : {}),
        ...(Object.keys(searchSpace).length > 0 ? { searchSpace } : {}),
        ...(secondaryObjectives.length > 0 ? { secondaryObjectives } : {}),
        prunerConfig: {
          enabled: enableAsha,
          minResource: 5,
          reductionFactor: 3,
        },
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create sweep.');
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
        className="sm:max-w-[500px] max-h-[85dvh] overflow-y-auto p-6 bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader>
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            New Sweep
          </DialogTitle>
          <DialogDescription className="sr-only">
            Configure search method, multi-objective metrics, and search space for an HPO sweep.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sweep-name" className="text-11 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="sweep-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter sweep name"
              className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              required
            />
          </div>

          {groups.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="sweep-group" className="text-11 font-medium text-foreground">
                Group
              </Label>
              <Select value={experimentId} onValueChange={setExperimentId}>
                <SelectTrigger
                  id="sweep-group"
                  size="sm"
                  className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
                >
                  <SelectValue placeholder="Select group" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  {groups.map((g) => (
                    <SelectItem
                      key={g.id}
                      value={g.id}
                      className="rounded-md text-13 py-1.5 px-2"
                    >
                      <div className="flex items-center gap-2">
                        <Folder className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                        <span className="truncate text-foreground">{g.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="sweep-new-group" className="text-11 font-medium text-foreground">
                Group
              </Label>
              <Input
                id="sweep-new-group"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Enter group name"
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                required
              />
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sweep-method" className="text-11 font-medium text-foreground">
                Method
              </Label>
              <Select value={method} onValueChange={(v) => setMethod(v as SweepMethod)}>
                <SelectTrigger
                  id="sweep-method"
                  size="sm"
                  className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  <SelectItem value="bayesian" className="text-13 rounded-md py-1.5 px-2">
                    Bayesian (TPE)
                  </SelectItem>
                  <SelectItem value="grid" className="text-13 rounded-md py-1.5 px-2">
                    Grid
                  </SelectItem>
                  <SelectItem value="random" className="text-13 rounded-md py-1.5 px-2">
                    Random (Halton)
                  </SelectItem>
                  <SelectItem value="manual" className="text-13 rounded-md py-1.5 px-2">
                    Manual
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sweep-obj-key" className="text-11 font-medium text-foreground">
                Primary Objective
              </Label>
              <Input
                id="sweep-obj-key"
                value={objectiveKey}
                onChange={(e) => setObjectiveKey(e.target.value)}
                placeholder="f1"
                className="h-8 text-13 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sweep-obj-dir" className="text-11 font-medium text-foreground">
                Direction
              </Label>
              <Select
                value={objectiveDirection}
                onValueChange={(v) => setObjectiveDirection(v as MetricDirection)}
              >
                <SelectTrigger
                  id="sweep-obj-dir"
                  size="sm"
                  className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  <SelectItem value="maximize" className="text-13 rounded-md py-1.5 px-2">
                    Maximize
                  </SelectItem>
                  <SelectItem value="minimize" className="text-13 rounded-md py-1.5 px-2">
                    Minimize
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {method !== 'manual' && (
            <SweepSearchSpaceSection
              searchSpace={searchSpace}
              onSearchSpaceChange={setSearchSpace}
              secondaryObjectives={secondaryObjectives}
              onSecondaryObjectivesChange={setSecondaryObjectives}
              enableAsha={enableAsha}
              onEnableAshaChange={setEnableAsha}
              maxTrials={maxTrials}
              onMaxTrialsChange={setMaxTrials}
            />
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
              {isPending ? 'Creating...' : 'Create Sweep'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
