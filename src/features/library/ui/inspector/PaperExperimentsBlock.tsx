'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, FlaskConical } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { apiGet } from '@/shared/lib/api';
import { buildExperimentsHref } from '@/shared/lib/experiments-routes';

interface LinkedExperimentGroup {
  id: string;
  code: string;
  name: string;
  hypothesis: string | null;
  conclusionStatus: 'open' | 'validated' | 'refuted' | 'inconclusive';
}

interface PaperExperimentsBlockProps {
  paperId?: string;
  spaceId?: string;
  projectId?: string | null;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function PaperExperimentsBlock({
  paperId,
  spaceId,
  projectId,
}: PaperExperimentsBlockProps) {
  const rawScope = projectId || spaceId || 'personal';
  const resolvedSpace = UUID_RE.test(rawScope) ? rawScope : 'personal';
  const isProjectScope = UUID_RE.test(rawScope);

  const query = useQuery({
    queryKey: ['library-paper-experiments', resolvedSpace, paperId ?? ''],
    queryFn: () =>
      apiGet<LinkedExperimentGroup[]>(
        `/api/v1/spaces/${encodeURIComponent(resolvedSpace)}/experiments?paperRefId=${encodeURIComponent(paperId!)}`,
      ),
    enabled: Boolean(paperId && UUID_RE.test(paperId)),
    staleTime: 20_000,
  });

  const groups = query.data ?? [];
  if (groups.length === 0) return null;

  return (
    <div className="flex flex-col gap-0.5 pt-0.5">
      {groups.map((exp) => {
        const href = buildExperimentsHref({
          projectId: isProjectScope ? resolvedSpace : null,
          groupId: exp.id,
        });

        return (
          <Link
            key={exp.id}
            href={href}
            className="group flex items-center justify-between gap-1.5 min-h-[26px] px-1.5 py-0.5 rounded-md hover:bg-muted transition-colors cursor-pointer select-none"
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <div className="size-4 shrink-0 flex items-center justify-center">
                <FlaskConical
                  className="size-3.5 text-muted-foreground group-hover:text-foreground transition-colors shrink-0"
                  strokeWidth={1.5}
                />
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="text-12 font-normal text-foreground truncate leading-snug">
                    {exp.name}
                  </p>
                </TooltipTrigger>
                <TooltipContent side="top">{exp.name}</TooltipContent>
              </Tooltip>
            </div>

            <span className="invisible group-hover:visible group-focus-within:visible max-md:visible size-5 flex items-center justify-center rounded-md text-muted-foreground group-hover:text-foreground shrink-0">
              <ExternalLink className="size-3.5 shrink-0" strokeWidth={1.5} />
            </span>
          </Link>
        );
      })}
    </div>
  );
}
