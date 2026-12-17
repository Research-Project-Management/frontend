'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, MoreVertical, Pencil, Trash2, X } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import {
  useExperimentLibraryPapersCoordinator,
  useGroupMutationsCoordinator,
} from '../../core/coordinator/group.coordinator';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { useExperimentDomainSpecsCoordinator } from '../../core/coordinator/group.coordinator';
import type { ProtocolItem } from '../../subsystems/reproducibility/types/repro.types';
import type { ConclusionStatus, ExperimentItem } from '../../types/group.types';
import { InspectorSection } from './InspectorSection';
import { NotesSection } from './NotesSection';

import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
const NONE_VALUE = '__none__';

const CONCLUSION_OPTIONS: ReadonlyArray<{
  value: ConclusionStatus;
  label: string;
  dotClass: string;
}> = [
  { value: 'open', label: 'Open', dotClass: 'bg-muted-foreground' },
  { value: 'validated', label: 'Validated', dotClass: 'bg-success' },
  { value: 'refuted', label: 'Refuted', dotClass: 'bg-destructive' },
  { value: 'inconclusive', label: 'Inconclusive', dotClass: 'bg-warning' },
];

interface GroupInspectorPanelProps {
  spaceId: string | null;
  isProject?: boolean;
  group: ExperimentItem;
  protocols: ProtocolItem[];
  canEdit: boolean;
  isTablet: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
}

export function GroupInspectorPanel({
  spaceId,
  isProject = false,
  group,
  protocols,
  canEdit,
  isTablet,
  scrollRef,
  onClose,
}: GroupInspectorPanelProps) {
  const openModal = useExperimentsUIStore((s) => s.openModal);
  const { updateGroup } = useGroupMutationsCoordinator(spaceId);
  const { data: domainSpecs = [] } = useExperimentDomainSpecsCoordinator(spaceId);
  const { papers, getPaperHref } = useExperimentLibraryPapersCoordinator(
    spaceId,
    Boolean(group.paperRefId) || canEdit,
  );

  const [nameDraft, setNameDraft] = useState(group.name);
  const [prevGroupName, setPrevGroupName] = useState(group.name);
  const [isNameFocused, setIsNameFocused] = useState(false);
  const skipNextBlurRef = useRef(false);
  const [expanded, setExpanded] = useState({
    overview: true,
    hypothesis: true,
    conclusion: true,
  });

  if (group.name !== prevGroupName) {
    setPrevGroupName(group.name);
    if (!isNameFocused) {
      setNameDraft(group.name);
    }
  }

  const status: ConclusionStatus = group.conclusionStatus ?? 'open';
  const activeConclusion =
    CONCLUSION_OPTIONS.find((opt) => opt.value === status) ?? CONCLUSION_OPTIONS[0];
  const domainLabel = domainSpecs.find((d) => d.id === group.domain)?.label ?? group.domain ?? '—';
  const linkedPaper = group.paperRefId
    ? papers.find((p) => p.id === group.paperRefId) ?? null
    : null;

  const commitName = () => {
    if (!canEdit) return;
    const clean = nameDraft.trim();
    if (!clean) {
      setNameDraft(group.name);
      return;
    }
    if (clean !== group.name) {
      void updateGroup({ id: group.id, body: { name: clean } });
    }
  };

  const labelClass =
    'text-11 font-medium text-muted-foreground text-right pr-1 select-none whitespace-nowrap truncate';
  const triggerClass =
    'w-full min-w-0 overflow-hidden px-2 text-12 border-transparent bg-transparent hover:bg-muted focus:border-primary shadow-none rounded-md cursor-pointer justify-between data-[size=sm]:h-7';

  return (
    <>
      <div className="sticky top-0 z-10 h-11 px-1.5 flex items-center gap-0.5 w-full min-w-0 border-b border-border bg-background shrink-0 select-none">
        <Tooltip>
          <TooltipTrigger asChild>
            <Input
              type="text"
              value={nameDraft}
              aria-label="Experiment group name"
              readOnly={!canEdit}
              onFocus={() => setIsNameFocused(true)}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                setIsNameFocused(false);
                if (skipNextBlurRef.current) {
                  skipNextBlurRef.current = false;
                  return;
                }
                commitName();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  skipNextBlurRef.current = true;
                  setIsNameFocused(false);
                  commitName();
                  e.currentTarget.blur();
                  queueMicrotask(() => {
                    skipNextBlurRef.current = false;
                  });
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  skipNextBlurRef.current = true;
                  setIsNameFocused(false);
                  setNameDraft(group.name);
                  e.currentTarget.blur();
                  queueMicrotask(() => {
                    skipNextBlurRef.current = false;
                  });
                }
              }}
              className={cn(
                'h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit]', 'flex-1 min-w-0 h-8 px-1.5 text-13 font-semibold tracking-tight text-foreground rounded-md outline-none truncate border transition-colors',
                canEdit
                  ? 'border-transparent cursor-pointer hover:bg-muted hover:border-border focus:cursor-text focus:bg-background focus:border-primary focus:ring-1 focus:ring-ring'
                  : 'border-transparent cursor-default',
              )}
            />
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {nameDraft}
          </TooltipContent>
        </Tooltip>

        <div className="flex items-center gap-0.5 shrink-0">
          {canEdit && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm"
                  type="button"
                  aria-label="Group actions"
                  className="relative size-7 flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors before:absolute before:-inset-1.5 md:before:hidden"
                >
                  <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={4}
                className="w-44 p-1.5 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay select-none space-y-0.5"
              >
                <DropdownMenuItem
                  onClick={() =>
                    openModal('rename-group', {
                      groupId: group.id,
                      code: group.code,
                      name: group.name,
                      domain: group.domain,
                      hypothesis: group.hypothesis,
                      conclusionStatus: group.conclusionStatus,
                      conclusionSummary: group.conclusionSummary,
                      protocolId: group.protocolId,
                      paperRefId: group.paperRefId,
                    })
                  }
                  className="h-8 gap-2 px-2.5 text-12 font-normal cursor-pointer rounded-md hover:bg-muted"
                >
                  <Pencil className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>Edit Group...</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuItem
                  onClick={() =>
                    openModal('delete-group', {
                      groupId: group.id,
                      code: group.code,
                      name: group.name,
                    })
                  }
                  className="h-8 gap-2 px-2.5 text-12 font-normal cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md"
                >
                  <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                  <span>Delete Group</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {isTablet && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm"
                  type="button"
                  onClick={onClose}
                  aria-label="Close inspector"
                  className="relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                >
                  <X className="size-4 shrink-0" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Close inspector
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-16 bg-background scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        <InspectorSection
          id="overview"
          title="Overview"
          isExpanded={expanded.overview}
          onToggle={() => setExpanded((p) => ({ ...p, overview: !p.overview }))}
        >
          <dl className="space-y-0.5 text-12">
            <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
              <dt className={labelClass}>Code</dt>
              <dd className="px-2 h-7 flex items-center min-w-0">
                <ArchivalTag value={group.code} borderless={false} />
              </dd>
            </div>

            <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
              <dt className={labelClass}>Conclusion</dt>
              <dd className="min-w-0">
                {canEdit ? (
                  <Select
                    value={status}
                    onValueChange={(next) => {
                      const opt = CONCLUSION_OPTIONS.find((o) => o.value === next);
                      if (opt) void updateGroup({ id: group.id, body: { conclusionStatus: opt.value } });
                    }}
                  >
                    <SelectTrigger
                      size="sm"
                      aria-label="Group conclusion status"
                      className={triggerClass}
                    >
                      <SelectValue>
                        <span className="inline-flex items-center gap-2">
                          <span className={cn('size-1.5 rounded-full shrink-0', activeConclusion.dotClass)} />
                          <span>{activeConclusion.label}</span>
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      {CONCLUSION_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className="text-12 rounded-md py-1 px-2">
                          <span className="inline-flex items-center gap-2">
                            <span className={cn('size-1.5 rounded-full shrink-0', opt.dotClass)} />
                            <span>{opt.label}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="inline-flex items-center gap-2 px-2 h-7 text-foreground">
                    <span className={cn('size-1.5 rounded-full shrink-0', activeConclusion.dotClass)} />
                    <span>{activeConclusion.label}</span>
                  </span>
                )}
              </dd>
            </div>

            <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
              <dt className={labelClass}>Domain</dt>
              <dd className="min-w-0">
                {canEdit ? (
                  <Select
                    value={group.domain ?? 'ai-ml'}
                    onValueChange={(next) => {
                      const preset = domainSpecs.find((p) => p.id === next);
                      if (preset) void updateGroup({ id: group.id, body: { domain: preset.id } });
                    }}
                  >
                    <SelectTrigger size="sm" aria-label="Research domain" className={triggerClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="w-[var(--radix-select-trigger-width)] max-w-[min(20rem,calc(100vw-2rem))] bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      {domainSpecs.map((preset) => (
                        <SelectItem key={preset.id} value={preset.id} className="text-12 rounded-md py-1 px-2">
                          {preset.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="block px-2 h-7 leading-7 truncate text-foreground">
                    {domainLabel}
                  </span>
                )}
              </dd>
            </div>

            {(Boolean(group.protocolId) || (canEdit && protocols.length > 0)) && (
              <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
                <dt className={labelClass}>Protocol</dt>
                <dd className="min-w-0">
                  {canEdit && (protocols.length > 0 || Boolean(group.protocolId)) ? (
                    <Select
                      value={group.protocolId ?? NONE_VALUE}
                      onValueChange={(val) =>
                        void updateGroup({
                          id: group.id,
                          body: { protocolId: val === NONE_VALUE ? null : val },
                        })
                      }
                    >
                      <SelectTrigger size="sm" aria-label="Group protocol" className={triggerClass}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        className="w-[var(--radix-select-trigger-width)] max-w-[min(20rem,calc(100vw-2rem))] bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                      >
                        <SelectItem value={NONE_VALUE} className="text-12 rounded-md py-1 px-2">
                          None
                        </SelectItem>
                        {protocols.map((p) => (
                          <SelectItem key={p.id} value={p.id} className="text-12 rounded-md py-1 px-2">
                            {p.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="block px-2 h-7 leading-7 truncate text-foreground">
                      {protocols.find((p) => p.id === group.protocolId)?.title ?? '—'}
                    </span>
                  )}
                </dd>
              </div>
            )}

            {group.paperRefId && (
              <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
                <dt className={labelClass}>Paper</dt>
                <dd className="px-2 h-7 flex items-center min-w-0">
                  <Link
                    href={getPaperHref(group.paperRefId, isProject)}
                    title={linkedPaper?.title || 'Open linked Library paper'}
                    className="inline-flex items-center gap-1 min-w-0 text-12 text-foreground hover:underline underline-offset-2"
                  >
                    <span className="truncate">{linkedPaper?.title || 'Linked paper'}</span>
                    <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                  </Link>
                </dd>
              </div>
            )}
          </dl>
        </InspectorSection>

        <InspectorSection
          id="notes"
          title="Hypothesis"
          isExpanded={expanded.hypothesis}
          onToggle={() => setExpanded((p) => ({ ...p, hypothesis: !p.hypothesis }))}
        >
          <NotesSection
            key={`${group.id}:hyp`}
            notes={group.hypothesis}
            canEdit={canEdit}
            placeholder="Add hypothesis..."
            ariaLabel="Group research hypothesis"
            emptyText="No hypothesis recorded."
            onSaveNotes={(hypothesis) =>
              void updateGroup({ id: group.id, body: { hypothesis } })
            }
          />
        </InspectorSection>

        <InspectorSection
          id="conclusion"
          title="Conclusion"
          isExpanded={expanded.conclusion}
          onToggle={() => setExpanded((p) => ({ ...p, conclusion: !p.conclusion }))}
        >
          <NotesSection
            key={`${group.id}:conc`}
            notes={group.conclusionSummary ?? null}
            canEdit={canEdit}
            placeholder="Add conclusion..."
            ariaLabel="Group conclusion summary"
            emptyText="No conclusion summary recorded."
            onSaveNotes={(conclusionSummary) =>
              void updateGroup({ id: group.id, body: { conclusionSummary } })
            }
          />
        </InspectorSection>
      </div>
    </>
  );
}
