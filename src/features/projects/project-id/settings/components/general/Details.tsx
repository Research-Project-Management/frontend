'use client';

import React, { useState } from 'react';
import {
  Info,
  Loader2,
  CalendarDays,
  ChevronDown,
  Check,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Textarea } from '@/shared/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Calendar } from '@/shared/components/ui/calendar';
import { cn } from '@/shared/lib/utils';
import {
  PROJECT_STATUS_OPTIONS,
  type ProjectStatusValue,
} from '../../schemas/general.schema';
import { PROJECT_PRIORITY_OPTIONS } from '@/features/projects/shell/components/project/create-project.constants';
import type { ProjectPriority } from '@/features/projects/shell/types/project.types';

interface GeneralDetailsProps {
  projectId?: string;
  name: string;
  identifier: string;
  description: string;
  institution?: string;
  researchField?: string;
  createdAt?: string;
  status?: ProjectStatusValue;
  priority?: ProjectPriority;
  startDate?: string | null;
  targetDate?: string | null;
  lead?: {
    id?: string;
    name?: string | null;
    email?: string | null;
    avatar?: string | null;
  } | null;
  isSaving: boolean;
  hasChanges: boolean;
  errors?: Record<string, { message?: string } | undefined>;
  onNameChange: (val: string) => void;
  onIdentifierChange: (val: string) => void;
  onDescriptionChange: (val: string) => void;
  onInstitutionChange?: (val: string) => void;
  onResearchFieldChange?: (val: string) => void;
  onStatusChange?: (val: ProjectStatusValue) => void;
  onPriorityChange?: (val: ProjectPriority) => void;
  onStartDateChange?: (val: string | null) => void;
  onTargetDateChange?: (val: string | null) => void;
  onDiscard?: () => void;
  onSubmit: () => void;
}

function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateLabel(dateStr: string | null | undefined, fallback: string): string {
  if (!dateStr) return fallback;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function GeneralDetails({
  name,
  identifier,
  description,
  institution = '',
  researchField = '',
  createdAt,
  status = 'active',
  priority = 'none',
  startDate,
  targetDate,
  lead,
  isSaving,
  hasChanges,
  errors,
  onNameChange,
  onIdentifierChange,
  onDescriptionChange,
  onInstitutionChange,
  onResearchFieldChange,
  onStatusChange,
  onPriorityChange,
  onStartDateChange,
  onTargetDateChange,
  onDiscard,
  onSubmit,
}: GeneralDetailsProps) {
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openPriorityPopover, setOpenPriorityPopover] = useState(false);
  const [openStartDatePopover, setOpenStartDatePopover] = useState(false);
  const [openTargetDatePopover, setOpenTargetDatePopover] = useState(false);

  const activeStatusOption =
    PROJECT_STATUS_OPTIONS.find((opt) => opt.value === status) ?? PROJECT_STATUS_OPTIONS[1];
  const activePriorityOption =
    PROJECT_PRIORITY_OPTIONS.find((opt) => opt.value === priority) ?? PROJECT_PRIORITY_OPTIONS[0];
  const ActivePriorityIcon = activePriorityOption.icon;

  const handleIdentifierInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
    onIdentifierChange(clean);
  };

  const formattedCreated = formatDateLabel(createdAt, '—');
  const leadInitials = lead?.name
    ? lead.name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('')
    : 'PI';

  return (
    <div className="space-y-5">
      {/* 1. Full-width Name */}
      <div className="space-y-1.5">
        <Label htmlFor="project-general-name" className="text-12 font-medium text-foreground">
          Name
        </Label>
        <Input
          id="project-general-name"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="e.g. Deep Learning for Genome Analysis"
          className={cn(
            'h-9 text-13 rounded-md border-border bg-background px-3 focus-visible:ring-1 focus-visible:ring-ring',
            errors?.name && 'border-destructive focus-visible:ring-destructive',
          )}
        />
        {errors?.name && (
          <p className="text-11 text-destructive font-medium px-0.5">{errors.name.message}</p>
        )}
      </div>

      {/* 2. Full-width Description */}
      <div className="space-y-1.5">
        <Label htmlFor="project-general-description" className="text-12 font-medium text-foreground">
          Description
        </Label>
        <Textarea
          id="project-general-description"
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder="Objectives, scope, and research methodology..."
          className="text-13 min-h-[96px] rounded-md border-border bg-background focus-visible:ring-1 focus-visible:ring-ring resize-y px-3 py-2.5 leading-relaxed"
        />
      </div>

      {/* 3. Two-Column Metadata & Planning Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
        {/* Identifier */}
        <div className="space-y-1.5 min-w-0">
          <Label htmlFor="project-general-identifier" className="text-12 font-medium text-foreground">
            Identifier
          </Label>
          <div className="relative">
            <Input
              id="project-general-identifier"
              value={identifier}
              onChange={handleIdentifierInput}
              placeholder="e.g. DLGA"
              className={cn(
                'h-9 text-13 font-mono font-medium rounded-md border-border bg-background px-3 pr-8 focus-visible:ring-1 focus-visible:ring-ring',
                errors?.identifier && 'border-destructive focus-visible:ring-destructive',
              )}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 size-5 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring rounded transition-colors before:absolute before:-inset-2 md:before:hidden"
                  aria-label="Identifier info"
                >
                  <Info className="size-3.5 shrink-0" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="text-12 max-w-xs shadow-overlay">
                Prefix for work items in this project (e.g. {identifier || 'PRJ'}-1).
              </TooltipContent>
            </Tooltip>
          </div>
          {errors?.identifier && (
            <p className="text-11 text-destructive font-medium px-0.5">{errors.identifier.message}</p>
          )}
        </div>

        {/* Status & Priority */}
        <div className="grid grid-cols-2 gap-3 min-w-0">
          <div className="space-y-1.5 min-w-0">
            <Label className="text-12 font-medium text-foreground">Status</Label>
            <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Project status"
                  className="w-full flex items-center justify-between gap-2 h-9 px-3 rounded-md border border-border bg-background hover:bg-muted text-13 font-normal text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: activeStatusOption.color }}
                    />
                    <span className="truncate">{activeStatusOption.label}</span>
                  </span>
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[var(--radix-popover-trigger-width)] min-w-40 p-1 rounded-md border border-border bg-popover z-100 space-y-0.5 shadow-overlay"
              >
                {PROJECT_STATUS_OPTIONS.map((opt) => {
                  const isSelected = opt.value === status;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onStatusChange?.(opt.value);
                        setOpenStatusPopover(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-12 transition-colors cursor-pointer text-left',
                        isSelected
                          ? 'bg-muted font-medium text-foreground'
                          : 'hover:bg-muted text-foreground',
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: opt.color }}
                        />
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {isSelected && <Check className="size-3.5 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-1.5 min-w-0">
            <Label className="text-12 font-medium text-foreground">Priority</Label>
            <Popover open={openPriorityPopover} onOpenChange={setOpenPriorityPopover}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Project priority"
                  className="w-full flex items-center justify-between gap-2 h-9 px-3 rounded-md border border-border bg-background hover:bg-muted text-13 font-normal text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <span className="flex items-center gap-2 truncate">
                    <ActivePriorityIcon className="size-3.5 shrink-0" />
                    <span className="truncate">{activePriorityOption.label}</span>
                  </span>
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[var(--radix-popover-trigger-width)] min-w-40 p-1 rounded-md border border-border bg-popover z-100 space-y-0.5 shadow-overlay"
              >
                {PROJECT_PRIORITY_OPTIONS.map((opt) => {
                  const OptIcon = opt.icon;
                  const isSelected = opt.value === priority;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onPriorityChange?.(opt.value);
                        setOpenPriorityPopover(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-12 transition-colors cursor-pointer text-left',
                        isSelected
                          ? 'bg-muted font-medium text-foreground'
                          : 'hover:bg-muted text-foreground',
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <OptIcon className="size-3.5 shrink-0" />
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {isSelected && <Check className="size-3.5 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Institution */}
        <div className="space-y-1.5 min-w-0">
          <Label htmlFor="project-general-institution" className="text-12 font-medium text-foreground">
            Institution
          </Label>
          <Input
            id="project-general-institution"
            value={institution}
            onChange={(e) => onInstitutionChange?.(e.target.value)}
            maxLength={150}
            placeholder="e.g. TDTU — AI & Systems Lab"
            className="h-9 text-13 rounded-md border-border bg-background px-3 focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {/* Research field */}
        <div className="space-y-1.5 min-w-0">
          <Label htmlFor="project-general-field" className="text-12 font-medium text-foreground">
            Research field
          </Label>
          <Input
            id="project-general-field"
            value={researchField}
            onChange={(e) => onResearchFieldChange?.(e.target.value)}
            placeholder="e.g. Natural Language Processing"
            className="h-9 text-13 rounded-md border-border bg-background px-3 focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {/* Start date */}
        <div className="space-y-1.5 min-w-0">
          <Label className="text-12 font-medium text-foreground">Start date</Label>
          <Popover open={openStartDatePopover} onOpenChange={setOpenStartDatePopover}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  'w-full flex items-center justify-between gap-2 h-9 px-3 rounded-md border border-border bg-background hover:bg-muted text-13 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  startDate ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <CalendarDays className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{formatDateLabel(startDate, 'Select date')}</span>
                </span>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-auto p-0 rounded-md border border-border bg-popover z-100 shadow-overlay"
            >
              <Calendar
                mode="single"
                selected={startDate ? new Date(startDate) : undefined}
                defaultMonth={startDate ? new Date(startDate) : undefined}
                onSelect={(date) => {
                  onStartDateChange?.(date ? toLocalIsoDate(date) : null);
                  setOpenStartDatePopover(false);
                }}
                className="p-3 text-xs"
              />
            </PopoverContent>
          </Popover>
        </div>

        {/* Target date */}
        <div className="space-y-1.5 min-w-0">
          <Label className="text-12 font-medium text-foreground">Target date</Label>
          <Popover open={openTargetDatePopover} onOpenChange={setOpenTargetDatePopover}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  'w-full flex items-center justify-between gap-2 h-9 px-3 rounded-md border border-border bg-background hover:bg-muted text-13 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  targetDate ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <CalendarDays className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{formatDateLabel(targetDate, 'Select date')}</span>
                </span>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-auto p-0 rounded-md border border-border bg-popover z-100 shadow-overlay"
            >
              <Calendar
                mode="single"
                selected={targetDate ? new Date(targetDate) : undefined}
                defaultMonth={targetDate ? new Date(targetDate) : undefined}
                onSelect={(date) => {
                  onTargetDateChange?.(date ? toLocalIsoDate(date) : null);
                  setOpenTargetDatePopover(false);
                }}
                className="p-3 text-xs"
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* 4. Frameless Action & Metadata Bar */}
      <div className="flex items-center justify-between gap-4 pt-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={onSubmit}
            disabled={!hasChanges || isSaving || !name.trim()}
            className="relative h-8 px-3.5 text-12 font-medium bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer rounded-md shadow-none shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 md:before:hidden"
          >
            {isSaving && <Loader2 className="mr-1.5 size-3.5 animate-spin motion-reduce:animate-none shrink-0" />}
            Save changes
          </Button>

          {hasChanges && onDiscard && (
            <Button
              type="button"
              variant="outline"
              onClick={onDiscard}
              disabled={isSaving}
              className="h-8 px-3 text-12 font-medium rounded-md border-border bg-background hover:bg-muted text-foreground cursor-pointer"
            >
              Discard
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2.5 text-12 text-muted-foreground flex-wrap">
          {lead && (
            <div className="flex items-center gap-1.5 min-w-0">
              <span>Lead</span>
              <Avatar className="size-4 shrink-0">
                {lead.avatar ? (
                  <AvatarImage src={lead.avatar} alt={lead.name || 'Lead'} />
                ) : null}
                <AvatarFallback className="text-9 font-medium bg-primary/10 text-primary">
                  {leadInitials}
                </AvatarFallback>
              </Avatar>
              <span className="font-medium text-foreground truncate max-w-[150px]">
                {lead.name || lead.email || 'Lead'}
              </span>
            </div>
          )}
          {lead && <span className="text-border">·</span>}
          <span className="italic tabular-nums">Created on {formattedCreated}</span>
        </div>
      </div>
    </div>
  );
}
