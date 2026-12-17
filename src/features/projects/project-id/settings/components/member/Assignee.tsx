'use client';

import React, { useState } from 'react';
import { User as UserIcon, ChevronDown, Check, X } from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/shared/components/ui/avatar';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import type { ProjectMemberItem } from '../../types/member.types';
import { Button } from "@/shared/components/ui/button";

interface AssigneeProps {
  members: ProjectMemberItem[];
  defaultAssigneeId: string | null;
  onSelect: (userId: string | null) => void;
  disabled?: boolean;
}

export function Assignee({
  members,
  defaultAssigneeId,
  onSelect,
  disabled,
}: AssigneeProps) {
  const [open, setOpen] = useState(false);

  const selected = members.find((m) => m.userId === defaultAssigneeId);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h3 className="text-13 font-medium text-foreground">Default assignee</h3>
        <p className="text-12 text-muted-foreground mt-0.5">
          Select the default assignee for the project.
        </p>
      </div>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            disabled={disabled}
            variant="ghost" className={cn(
              "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent", 'relative w-full sm:w-72 h-8 flex items-center justify-between px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0 before:absolute before:-inset-1 md:before:hidden',
              disabled && 'opacity-60 cursor-not-allowed'
            )}
          >
            <div className="flex items-center gap-2 min-w-0 truncate">
              {selected ? (
                <>
                  <Avatar className="size-5 shrink-0 rounded-full border border-border">
                    {selected.user.avatar && (
                      <AvatarImage src={selected.user.avatar} className="object-cover" />
                    )}
                    <AvatarFallback className="text-11 bg-muted font-medium">
                      {selected.user.name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate font-medium text-foreground">
                    {selected.user.name}
                  </span>
                </>
              ) : (
                <>
                  <UserIcon className="size-3.5 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">Select default assignee</span>
                </>
              )}
            </div>
            <ChevronDown className="size-3.5 text-muted-foreground shrink-0 ml-2" />
          </Button>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          className="w-72 p-0 rounded-md border border-border bg-popover shadow-overlay overflow-hidden"
        >
          <Command className="bg-transparent">
            <CommandInput placeholder="Search members..." className="h-8 text-12" />
            <CommandList className="max-h-56">
              <CommandEmpty className="py-4 text-center text-12 text-muted-foreground">
                No members found.
              </CommandEmpty>
              <CommandGroup>
                {selected && (
                  <CommandItem
                    value="__unassigned__"
                    onSelect={() => {
                      onSelect(null);
                      setOpen(false);
                    }}
                    className="h-8 gap-2 px-2 text-12 text-muted-foreground cursor-pointer"
                  >
                    <X className="size-3.5 shrink-0" />
                    <span>Unassigned</span>
                  </CommandItem>
                )}
                {members.map((m) => {
                  const isSelected = m.userId === defaultAssigneeId;
                  return (
                    <CommandItem
                      key={m.userId}
                      value={`${m.user.name} ${m.user.email || ''}`}
                      onSelect={() => {
                        onSelect(m.userId);
                        setOpen(false);
                      }}
                      className="h-8 justify-between px-2 text-12 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="size-5 shrink-0 rounded-full border border-border/60">
                          {m.user.avatar && (
                            <AvatarImage src={m.user.avatar} className="object-cover" />
                          )}
                          <AvatarFallback className="text-10 bg-muted font-medium">
                            {m.user.name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate">{m.user.name}</span>
                      </div>
                      {isSelected && <Check className="size-3.5 text-primary shrink-0 ml-2" />}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
