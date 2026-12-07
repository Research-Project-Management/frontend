'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, FlaskConical } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { apiGet } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';

interface LinkedExperimentGroup {
  id: string;
  code: string;
  name: string;
  hypothesis: string | null;
  conclusionStatus: 'open' | 'supported' | 'refuted' | 'inconclusive';
  _count?: { runs?: number };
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
    <div className="space-y-1 pt-1">
      <div className="flex items-center justify-between px-1">
        <span className="text-11 font-medium text-muted-foreground">
          Linked Experiments
        </span>
        <span className="font-mono text-10 text-muted-foreground tabular-nums">
          {groups.length}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        {groups.map((exp) => {
          const href = isProjectScope
            ? `/projects/${encodeURIComponent(resolvedSpace)}/experiments?groupId=${encodeURIComponent(exp.id)}`
            : `/experiments?groupId=${encodeURIComponent(exp.id)}`;
          const runCount = exp._count?.runs ?? 0;

          return (
            <Link
              key={exp.id}
              href={href}
              className="group flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/20 px-2 py-1.5 hover:bg-muted transition-colors"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <FlaskConical
                  className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground"
                  strokeWidth={1.5}
                />
                <span className="font-mono text-11 text-muted-foreground shrink-0">
                  {exp.code}
                </span>
                <span className="text-12 font-medium text-foreground truncate">
                  {exp.name}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {exp.conclusionStatus && exp.conclusionStatus !== 'open' && (
                  <Badge
                    variant={
                      exp.conclusionStatus === 'supported'
                        ? 'completed'
                        : 'outline'
                    }
                    className={cn(
                      'h-4 px-1 text-10 capitalize',
                      exp.conclusionStatus === 'refuted' &&
                        'border-destructive/40 bg-destructive/10 text-destructive',
                    )}
                  >
                    {exp.conclusionStatus}
                  </Badge>
                )}
                <span className="font-mono text-10 text-muted-foreground tabular-nums">
                  {`${runCount} ${runCount === 1 ? 'run' : 'runs'}`}
                </span>
                <ArrowUpRight
                  className="size-3 text-muted-foreground group-hover:text-foreground shrink-0"
                  strokeWidth={1.5}
                />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
