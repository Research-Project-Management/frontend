'use client';

import React from 'react';
import {
  useAiCommandsQuery,
  useAiPresetsQuery,
  useAiSkillsQuery,
} from '@/features/ai';
import { Badge } from '@/shared/components/ui/badge';

export function AiExtensionsTab() {
  const { data: presets = [], isLoading: loadingPresets } = useAiPresetsQuery();
  const { data: skillCatalog, isLoading: loadingSkills } = useAiSkillsQuery();
  const { data: commands = [], isLoading: loadingCommands } = useAiCommandsQuery();

  const skills = skillCatalog?.skills ?? [];
  const digest = skillCatalog?.digest ?? '';

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      <section className="space-y-3">
        <div>
          <h3 className="text-14 font-semibold text-foreground tracking-tight">
            Agent Presets
          </h3>
          <p className="text-12 text-muted-foreground mt-0.5">
            Version-pinned assistant personas selectable inside the Composer options menu.
          </p>
        </div>

        {loadingPresets ? (
          <p className="text-12 text-muted-foreground">Loading presets…</p>
        ) : presets.length === 0 ? (
          <p className="text-12 text-muted-foreground">No presets registered.</p>
        ) : (
          <div className="divide-y divide-border rounded-md border border-border bg-card shadow-none">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="flex items-start justify-between gap-4 px-4 py-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-13 font-medium text-foreground">
                      {preset.name}
                    </span>
                    <Badge variant="outline" className="text-10 font-mono font-normal">
                      v{preset.version}
                    </Badge>
                    {preset.preferredModel && (
                      <Badge variant="secondary" className="text-10 font-mono font-normal">
                        {preset.preferredModel}
                      </Badge>
                    )}
                  </div>
                  <p className="text-12 text-muted-foreground">
                    {preset.description}
                  </p>
                </div>
                <span className="text-11 font-mono text-muted-foreground shrink-0">
                  {preset.id}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-14 font-semibold text-foreground tracking-tight">
              Progressive Skills
            </h3>
            <p className="text-12 text-muted-foreground mt-0.5">
              On-demand specialized instruction packs loaded dynamically by AI specialists.
            </p>
          </div>
          {digest && (
            <Badge variant="outline" className="text-10 font-mono font-normal">
              SHA-256: {digest.slice(0, 12)}
            </Badge>
          )}
        </div>

        {loadingSkills ? (
          <p className="text-12 text-muted-foreground">Loading skills…</p>
        ) : skills.length === 0 ? (
          <p className="text-12 text-muted-foreground">No skills installed.</p>
        ) : (
          <div className="divide-y divide-border rounded-md border border-border bg-card shadow-none">
            {skills.map((skill) => (
              <div
                key={skill.name}
                className="flex items-start justify-between gap-4 px-4 py-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <span className="text-13 font-mono font-medium text-foreground">
                    {skill.name}
                  </span>
                  <p className="text-12 text-muted-foreground">
                    {skill.description}
                  </p>
                </div>
                {skill.userInvocable && (
                  <Badge variant="secondary" className="text-10 font-normal shrink-0">
                    User-invocable
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-border pt-6">
        <div>
          <h3 className="text-14 font-semibold text-foreground tracking-tight">
            Slash Commands
          </h3>
          <p className="text-12 text-muted-foreground mt-0.5">
            Type <span className="font-mono text-foreground">/</span> in the AI Composer to trigger these commands.
          </p>
        </div>

        {loadingCommands ? (
          <p className="text-12 text-muted-foreground">Loading commands…</p>
        ) : commands.length === 0 ? (
          <p className="text-12 text-muted-foreground">No commands registered.</p>
        ) : (
          <div className="divide-y divide-border rounded-md border border-border bg-card shadow-none">
            {commands.map((cmd) => (
              <div key={cmd.name} className="px-4 py-2.5 space-y-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-12 font-mono font-medium text-foreground">
                    /{cmd.name}
                  </span>
                  <span className="text-11 font-mono text-muted-foreground">
                    {cmd.usage}
                  </span>
                </div>
                <p className="text-12 text-muted-foreground">{cmd.description}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
