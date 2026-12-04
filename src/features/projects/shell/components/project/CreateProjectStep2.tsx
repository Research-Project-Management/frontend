'use client';

import React from 'react';
import { Button } from '@/shared/components/ui/button';
import { Switch } from '@/shared/components/ui/switch';
import { ProjectAvatar } from '@/shared/components/icons';
import { PROJECT_MODULE_OPTIONS } from './create-project.constants';
import type { Project } from '../../types/project.types';

interface CreateProjectStep2Props {
  avatar: string;
  projectName: string;
  createdProject: Project | null;
  activeModules: string[];
  onToggleModule: (modId: string) => void;
  onClose: () => void;
  onOpenProject: () => void;
}

export function CreateProjectStep2({
  avatar,
  projectName,
  createdProject,
  activeModules,
  onToggleModule,
  onClose,
  onOpenProject,
}: CreateProjectStep2Props) {
  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 sm:px-6 pt-4 sm:pt-5 pb-3 shrink-0">
        <h2 className="text-18 sm:text-20 font-semibold text-foreground tracking-tight">
          Configure project features
        </h2>
        <p className="text-13 text-muted-foreground mt-0.5">
          Choose which features to enable for this project.
        </p>
      </div>

      <div className="flex-1 min-h-0 px-5 sm:px-6 pb-4 space-y-2 overflow-y-auto custom-scrollbar">
        {PROJECT_MODULE_OPTIONS.map((mod) => {
          const isActive = activeModules.includes(mod.id);
          return (
            <div
              key={mod.id}
              className="rounded-md border border-border p-3 sm:p-3.5 bg-background flex items-center justify-between gap-3.5 transition-colors hover:border-border/80"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <h3 className="text-13 sm:text-14 font-medium text-foreground leading-tight">
                  {mod.title}
                </h3>
                <p className="text-12 sm:text-13 text-muted-foreground leading-relaxed mt-0.5">
                  {mod.desc}
                </p>
              </div>
              <Switch
                checked={isActive}
                onCheckedChange={() => onToggleModule(mod.id)}
              />
            </div>
          );
        })}
      </div>

      <div className="border-t border-border px-5 sm:px-6 py-3 bg-background flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 text-13 text-foreground font-medium truncate min-w-0">
          <span className="text-muted-foreground">Congrats!</span>
          <ProjectAvatar avatar={avatar} name={projectName} size="sm" />
          <span className="font-semibold truncate text-foreground">
            {createdProject?.name || projectName}
          </span>
          <span className="text-muted-foreground">created.</span>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 px-3 text-12 font-medium rounded-md cursor-pointer border border-border hover:bg-muted text-foreground transition-colors relative before:absolute before:-inset-1 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Close
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onOpenProject}
            className="h-8 px-3.5 text-12 font-medium rounded-md bg-primary hover:bg-primary-hover text-primary-foreground shadow-none cursor-pointer transition-colors relative before:absolute before:-inset-1 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Open project
          </Button>
        </div>
      </div>
    </div>
  );
}
