'use client';

import React, { useState } from 'react';
import { Copy, X } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/utils';
import { computeProtocolVerification } from '../core/repro.vm';
import type { ProtocolItem, ProtocolStep } from '../types/repro.types';

interface ProtocolDetailPanelProps {
  protocol: ProtocolItem;
  canEdit: boolean;
  onUpdateSteps: (steps: ProtocolStep[]) => void;
  onCopyCommand: (text: string) => void;
  onClose: () => void;
}

export function ProtocolDetailPanel({
  protocol,
  canEdit,
  onUpdateSteps,
  onCopyCommand,
  onClose,
}: ProtocolDetailPanelProps) {
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCmd, setDraftCmd] = useState('');

  const steps = Array.isArray(protocol.steps) ? protocol.steps : [];
  const stats = computeProtocolVerification(steps);
  const versionLabel = protocol.version.startsWith('v')
    ? protocol.version
    : `v${protocol.version}`;

  const handleToggleStep = (stepIdx: number) => {
    if (!canEdit) return;
    const nextSteps = steps.map((s, idx) =>
      idx === stepIdx ? { ...s, isVerified: !s.isVerified } : s,
    );
    onUpdateSteps(nextSteps);
  };

  const handleRemoveStep = (stepIdx: number) => {
    if (!canEdit) return;
    const nextSteps = steps
      .filter((_, idx) => idx !== stepIdx)
      .map((s, idx) => ({ ...s, stepNumber: idx + 1 }));
    onUpdateSteps(nextSteps);
  };

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim();
    if (!canEdit || !cleanTitle) return;
    const nextSteps: ProtocolStep[] = [
      ...steps,
      {
        stepNumber: steps.length + 1,
        title: cleanTitle,
        commandOrAction: draftCmd.trim(),
        isVerified: false,
      },
    ];
    onUpdateSteps(nextSteps);
    setDraftTitle('');
    setDraftCmd('');
  };

  return (
    <aside
      aria-label={`Protocol sheet for ${protocol.title}`}
      className="w-full lg:w-[460px] xl:w-[520px] shrink-0 lg:border-l border-border flex flex-1 lg:flex-initial lg:h-full min-h-0 flex-col overflow-hidden bg-background"
    >
      {/* Pinned Protocol Header */}
      <div className="h-10 shrink-0 px-3 border-b border-border bg-background flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-13 font-semibold text-foreground truncate">
            {protocol.title}
          </span>
          <span className="font-mono text-12 text-muted-foreground shrink-0">
            {versionLabel}
          </span>
          <Badge variant="outline" className="h-5 bg-muted/40 font-mono tabular-nums text-11 font-normal text-muted-foreground shrink-0">
            {stats.verified}/{stats.total} verified
          </Badge>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close protocol details"
          className="text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
        >
          <X className="size-4 shrink-0" strokeWidth={1.5} />
        </Button>
      </div>

      {/* Paper Canvas Reading & Checklist Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-canvas">
        {(protocol.doi || protocol.abstract) && (
          <div className="space-y-2">
            {protocol.doi && (
              <div>
                <ArchivalTag
                  value={protocol.doi}
                  type="doi"
                  href={`https://doi.org/${protocol.doi}`}
                  borderless={false}
                />
              </div>
            )}
            {protocol.abstract && (
              <p className="text-13 text-foreground/90 leading-relaxed select-text">
                {protocol.abstract}
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-12 select-none">
            <span className="font-medium text-foreground">
              Verification Checklist
            </span>
            <span className="tabular-nums text-11 text-muted-foreground">
              {stats.percent}% complete
            </span>
          </div>

          {steps.length === 0 ? (
            <div className="rounded-md border border-dashed border-border bg-background p-4 text-center text-12 text-muted-foreground">
              No procedural steps recorded yet.
            </div>
          ) : (
            <div className="space-y-2">
              {steps.map((step, idx) => {
                const showCommand =
                  Boolean(step.commandOrAction) &&
                  step.commandOrAction.trim() !== step.title.trim();
                return (
                  <div
                    key={`${protocol.id}-step-${step.stepNumber}-${idx}`}
                    className="flex items-start gap-2.5 rounded-md border border-border bg-background p-3 text-13"
                  >
                    <Checkbox
                      checked={step.isVerified}
                      disabled={!canEdit}
                      onCheckedChange={() => handleToggleStep(idx)}
                      aria-label={`Verify ${step.title}`}
                      className="mt-0.5 size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <span
                          className={cn(
                            'min-w-0 break-words font-medium text-foreground leading-snug',
                            step.isVerified && 'text-muted-foreground line-through',
                          )}
                        >
                          <span className="font-mono text-11 text-muted-foreground mr-1.5">
                            {idx + 1}.
                          </span>
                          {step.title}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {step.duration && (
                            <span className="font-mono text-11 text-muted-foreground">
                              {step.duration}
                            </span>
                          )}
                          {canEdit && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`Remove step ${step.title}`}
                              onClick={() => handleRemoveStep(idx)}
                              className="text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <X className="size-3.5" strokeWidth={1.5} />
                            </Button>
                          )}
                        </div>
                      </div>

                      {showCommand && (
                        <div className="group/cmd relative rounded-md border border-border bg-muted/40 px-2.5 py-1.5 pr-8 font-mono text-11 text-foreground overflow-x-auto select-text">
                          <pre className="whitespace-pre-wrap break-words">
                            {step.commandOrAction}
                          </pre>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Copy command for ${step.title}`}
                            onClick={() => onCopyCommand(step.commandOrAction)}
                            className="absolute top-1 right-1 text-muted-foreground hover:text-foreground hover:bg-background cursor-pointer"
                          >
                            <Copy className="size-3 shrink-0" strokeWidth={1.5} />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Pinned Step Composer */}
      {canEdit && (
        <form
          onSubmit={handleAddStep}
          className="shrink-0 border-t border-border bg-background p-3 space-y-2"
        >
          <Input
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="New step title..."
            aria-label="New protocol step title"
            className="h-8 text-12 bg-background border-border rounded-md"
          />
          <div className="flex items-center gap-2">
            <Input
              value={draftCmd}
              onChange={(e) => setDraftCmd(e.target.value)}
              placeholder="Shell command or verification instruction (optional)"
              aria-label="New protocol step command"
              className="h-8 flex-1 min-w-0 text-11 font-mono bg-background border-border rounded-md"
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={!draftTitle.trim()}
              className="h-8 px-3 text-12 font-medium rounded-md shadow-none cursor-pointer shrink-0"
            >
              Add step
            </Button>
          </div>
        </form>
      )}
    </aside>
  );
}
