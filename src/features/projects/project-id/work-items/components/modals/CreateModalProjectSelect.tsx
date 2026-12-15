'use client';

import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';

export interface CreateModalProjectOption {
  id: string;
  name: string;
}

export interface CreateModalProjectSelectProps {
  projects: CreateModalProjectOption[];
  projectId: string;
  onSelectProject: (projectId: string) => void;
  disabled?: boolean;
}

export function CreateModalProjectSelect({
  projects,
  projectId,
  onSelectProject,
  disabled = false,
}: CreateModalProjectSelectProps) {
  if (projects.length === 0) return null;

  return (
    <Select
      value={projectId}
      onValueChange={onSelectProject}
      disabled={disabled}
    >
      <SelectTrigger
        size="sm"
        aria-label="Select space"
        className="h-8 max-w-[220px] rounded-md border border-border bg-background px-2.5 text-12 font-medium text-foreground shadow-none"
      >
        <SelectValue placeholder="Select space" />
      </SelectTrigger>
      <SelectContent align="end" className="z-100">
        {projects.map((proj) => (
          <SelectItem key={proj.id} value={proj.id} className="text-12">
            {proj.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
