'use client';

import React from 'react';
import {
  CheckCircle2,
  Download,
  GitBranch,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  ARTIFACT_KIND_LABELS,
  ARTIFACT_STAGE_LABELS,
  formatBytes,
} from '../core/artifact.vm';
import type { ArtifactItem, ArtifactStage } from '../types/artifact.types';
import { ArtifactLineageGraph } from './ArtifactLineageGraph';

interface ArtifactDetailPanelProps {
  artifact: ArtifactItem;
  icon: LucideIcon;
  canEdit: boolean;
  onDownload: (artifactId: string) => void;
  onManageLineage: () => void;
  onUpdateStage: (stage: ArtifactStage) => void;
  onSelectRun: (runId: string) => void;
  onClose: () => void;
}

export function ArtifactDetailPanel({
  artifact,
  icon: KindIcon,
  canEdit,
  onDownload,
  onManageLineage,
  onUpdateStage,
  onSelectRun,
  onClose,
}: ArtifactDetailPanelProps) {
  const versionLabel = artifact.version.startsWith('v')
    ? artifact.version
    : `v${artifact.version}`;

  return (
    <aside
      aria-label={`Artifact details for ${artifact.name}`}
      className="w-full lg:w-[50%] xl:w-[52%] lg:min-w-[440px] shrink-0 lg:border-l border-border flex flex-1 lg:flex-initial lg:h-full min-h-0 flex-col overflow-hidden bg-background"
    >
      {/* Pinned Detail Header */}
      <div className="h-10 shrink-0 px-3 border-b border-border bg-background flex items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <KindIcon className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
          <span className="text-13 font-semibold text-foreground truncate">
            {artifact.name}
          </span>
          <span className="font-mono text-12 text-muted-foreground shrink-0">
            {versionLabel}
          </span>
          <Badge
            variant={
              artifact.stage === 'production'
                ? 'completed'
                : artifact.stage === 'staging'
                  ? 'started'
                  : 'secondary'
            }
            className="h-5 text-11 shrink-0"
          >
            {ARTIFACT_STAGE_LABELS[artifact.stage]}
          </Badge>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {artifact.fileNodeId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onDownload(artifact.id)}
              className="text-12 cursor-pointer"
            >
              <Download className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
              <span>Download</span>
            </Button>
          )}
          {canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onManageLineage}
              className="text-12 cursor-pointer"
            >
              <GitBranch className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
              <span>Link run</span>
            </Button>
          )}
          {canEdit && artifact.stage !== 'production' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onUpdateStage('production')}
              className="hidden sm:inline-flex text-12 cursor-pointer"
            >
              <CheckCircle2 className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
              <span>Promote</span>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close artifact details"
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="size-4 shrink-0" strokeWidth={1.5} />
          </Button>
        </div>
      </div>

      {/* Full-Height Scrollable Metadata + Lineage Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        <div className="rounded-md border border-border bg-card p-3.5 space-y-3 text-12">
          <div className="font-medium text-foreground">Artifact Metadata</div>
          {artifact.description && (
            <p className="text-12 text-muted-foreground leading-relaxed break-words">
              {artifact.description}
            </p>
          )}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-0.5 min-w-0">
              <dt className="text-11 text-muted-foreground">Kind</dt>
              <dd className="text-foreground font-medium truncate">
                {ARTIFACT_KIND_LABELS[artifact.kind]}
              </dd>
            </div>
            <div className="space-y-0.5 min-w-0">
              <dt className="text-11 text-muted-foreground">Format</dt>
              <dd className="font-mono text-foreground truncate">
                {artifact.format ? `.${artifact.format.replace(/^\./, '')}` : '—'}
              </dd>
            </div>
            <div className="space-y-0.5 min-w-0">
              <dt className="text-11 text-muted-foreground">Size</dt>
              <dd className="font-mono tabular-nums text-foreground truncate">
                {formatBytes(artifact.sizeBytes)}
              </dd>
            </div>
            <div className="space-y-0.5 min-w-0">
              <dt className="text-11 text-muted-foreground">SHA-256</dt>
              <dd className="min-w-0 truncate">
                {artifact.sha256 ? (
                  <ArchivalTag value={artifact.sha256} borderless={false}>
                    {artifact.sha256.slice(0, 12)}…
                  </ArchivalTag>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        <div className="min-w-0 rounded-md border border-border bg-card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2 text-12">
            <span className="font-medium text-foreground">
              Provenance & Lineage Graph
            </span>
            <span className="text-11 text-muted-foreground">
              Click any producer or consumer run node to inspect
            </span>
          </div>
          <ArtifactLineageGraph artifact={artifact} onSelectRun={onSelectRun} />
        </div>
      </div>
    </aside>
  );
}
