'use client';

import React from 'react';
import { Check, ListFilter } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/components/ui/dropdown-menu';
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/components/ui/button";

interface FilterProps {
  currentRole: string | null;
  onSelectRole: (role: string | null) => void;
}

const ROLES = [
  { id: null, label: 'All roles' },
  { id: 'owner', label: 'Owner' },
  { id: 'coordinator', label: 'Coordinator' },
  { id: 'contributor', label: 'Contributor' },
  { id: 'reviewer', label: 'Reviewer' },
];

export function Filter({ currentRole, onSelectRole }: FilterProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          aria-label={currentRole ? `Filter by role: ${currentRole}` : 'Filter members'}
          title={currentRole ? `Role: ${currentRole}` : 'Filter'}
          variant="ghost" className={cn(
            "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent", 'relative size-8 rounded-md border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0 before:absolute before:-inset-1 md:before:hidden',
            currentRole && 'border-foreground/40 text-foreground bg-muted/60',
          )}
        >
          <ListFilter className="size-4 shrink-0" />
          {currentRole && (
            <span className="absolute -top-1 -right-1 size-2 rounded-full bg-primary" />
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-36 p-1 rounded-md shadow-overlay">
        {ROLES.map((r) => {
          const isSelected = currentRole === r.id;
          return (
            <DropdownMenuItem
              key={r.label}
              onClick={() => onSelectRole(r.id)}
              className={cn(
                'flex items-center justify-between px-2.5 py-1.5 text-12 rounded-md cursor-pointer',
                isSelected && 'bg-muted font-medium text-foreground'
              )}
            >
              <span>{r.label}</span>
              {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
