'use client';

import React, { useMemo } from 'react';
import { Graph, layout } from '@dagrejs/dagre';
import type { ArtifactItem } from '../types/artifact.types';

interface ArtifactLineageGraphProps {
  artifact: ArtifactItem;
  onSelectRun?: (runId: string) => void;
}

interface DagNodeMeta {
  id: string;
  kind: 'producer' | 'artifact' | 'consumer' | 'placeholder';
  title: string;
  subtitle?: string;
  runId?: string;
  width: number;
  height: number;
}

export function ArtifactLineageGraph({
  artifact,
  onSelectRun,
}: ArtifactLineageGraphProps) {
  const dagModel = useMemo(() => {
    const links = artifact.runLinks ?? [];
    const producers = links.filter((l) => l.role === 'output');
    const consumers = links.filter((l) => l.role === 'input');

    const g = new Graph();
    g.setGraph({
      rankdir: 'LR',
      nodesep: 20,
      ranksep: 68,
      marginx: 24,
      marginy: 24,
    });
    g.setDefaultEdgeLabel(() => ({}));

    const nodes = new Map<string, DagNodeMeta>();
    const centerId = `art:${artifact.id}`;
    const centerMeta: DagNodeMeta = {
      id: centerId,
      kind: 'artifact',
      title: artifact.name,
      subtitle: `${artifact.kind} · v${artifact.version.replace(/^v/, '')}${artifact.sha256 ? ` · ${artifact.sha256.slice(0, 8)}` : ''}`,
      width: 216,
      height: 46,
    };
    nodes.set(centerId, centerMeta);
    g.setNode(centerId, { width: centerMeta.width, height: centerMeta.height });

    if (producers.length === 0) {
      const srcId = 'placeholder:src';
      const meta: DagNodeMeta = {
        id: srcId,
        kind: 'placeholder',
        title: 'Uploaded source',
        width: 184,
        height: 34,
      };
      nodes.set(srcId, meta);
      g.setNode(srcId, { width: meta.width, height: meta.height });
      g.setEdge(srcId, centerId);
    } else {
      for (const p of producers) {
        const nid = `prod:${p.id || p.runId}`;
        const meta: DagNodeMeta = {
          id: nid,
          kind: 'producer',
          title: p.run?.name ?? p.runId.slice(0, 8),
          subtitle: 'Producer (output)',
          runId: p.runId,
          width: 196,
          height: 40,
        };
        nodes.set(nid, meta);
        g.setNode(nid, { width: meta.width, height: meta.height });
        g.setEdge(nid, centerId);
      }
    }

    if (consumers.length === 0) {
      const dstId = 'placeholder:dst';
      const meta: DagNodeMeta = {
        id: dstId,
        kind: 'placeholder',
        title: 'No downstream runs',
        width: 184,
        height: 34,
      };
      nodes.set(dstId, meta);
      g.setNode(dstId, { width: meta.width, height: meta.height });
      g.setEdge(centerId, dstId);
    } else {
      for (const c of consumers) {
        const nid = `cons:${c.id || c.runId}`;
        const meta: DagNodeMeta = {
          id: nid,
          kind: 'consumer',
          title: c.run?.name ?? c.runId.slice(0, 8),
          subtitle: 'Consumer (input)',
          runId: c.runId,
          width: 196,
          height: 40,
        };
        nodes.set(nid, meta);
        g.setNode(nid, { width: meta.width, height: meta.height });
        g.setEdge(centerId, nid);
      }
    }

    layout(g);

    const graphLabel = g.graph();
    const width = Math.max(660, Math.ceil(graphLabel.width ?? 660));
    const height = Math.max(148, Math.ceil(graphLabel.height ?? 148));

    const positionedNodes = Array.from(nodes.values()).map((meta) => {
      const pos = g.node(meta.id);
      return {
        ...meta,
        x: (pos?.x ?? width / 2) - meta.width / 2,
        y: (pos?.y ?? height / 2) - meta.height / 2,
      };
    });

    const positionedEdges = g.edges().map((e) => {
      const edgeObj = g.edge(e);
      const pts = edgeObj?.points ?? [];
      const isDashed =
        e.v.startsWith('placeholder:') || e.w.startsWith('placeholder:');
      const pathD =
        pts.length >= 2
          ? pts
              .map(
                (pt: { x: number; y: number }, idx: number) =>
                  `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
              )
              .join(' ')
          : '';
      return {
        key: `${e.v}->${e.w}`,
        pathD,
        isDashed,
      };
    });

    return { width, height, positionedNodes, positionedEdges };
  }, [artifact]);

  return (
    <div className="rounded-md border border-border bg-background p-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${dagModel.width} ${dagModel.height}`}
          className="w-full min-w-[560px] h-auto max-h-[320px] select-none"
          role="img"
          aria-label={`Lineage graph for ${artifact.name}`}
        >
          {dagModel.positionedEdges.map((edge) =>
            edge.pathD ? (
              <path
                key={edge.key}
                d={edge.pathD}
                fill="none"
                className="stroke-border"
                strokeWidth={edge.isDashed ? '1.2' : '1.5'}
                strokeDasharray={edge.isDashed ? '4 4' : undefined}
              />
            ) : null,
          )}

          {dagModel.positionedNodes.map((node) => {
            const isCenter = node.kind === 'artifact';
            const isPlaceholder = node.kind === 'placeholder';
            const clickable = Boolean(node.runId && onSelectRun);

            return (
              <g
                key={node.id}
                transform={`translate(${node.x.toFixed(1)}, ${node.y.toFixed(1)})`}
                tabIndex={clickable ? 0 : undefined}
                role={clickable ? 'button' : undefined}
                aria-label={clickable ? `Inspect run ${node.title}` : undefined}
                onClick={() => {
                  if (node.runId) onSelectRun?.(node.runId);
                }}
                onKeyDown={
                  clickable
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (node.runId) onSelectRun?.(node.runId);
                        }
                      }
                    : undefined
                }
                className={
                  clickable
                    ? 'cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary'
                    : undefined
                }
              >
                <title>{node.title}</title>
                <rect
                  width={node.width}
                  height={node.height}
                  rx="6"
                  className={
                    isCenter
                      ? 'fill-card stroke-primary/60'
                      : isPlaceholder
                        ? 'fill-muted/30 stroke-border'
                        : 'fill-card stroke-border hover:stroke-primary/60'
                  }
                  strokeWidth={isCenter ? '1.5' : '1'}
                  strokeDasharray={isPlaceholder ? '4 3' : undefined}
                />
                {node.subtitle ? (
                  <>
                    <text
                      x={node.width / 2}
                      y="18"
                      textAnchor="middle"
                      className={
                        isCenter
                          ? 'fill-foreground text-[11px] font-semibold'
                          : 'fill-foreground text-[11px] font-medium'
                      }
                    >
                      {node.title.length > 26
                        ? `${node.title.slice(0, 25)}…`
                        : node.title}
                    </text>
                    <text
                      x={node.width / 2}
                      y="33"
                      textAnchor="middle"
                      className="fill-muted-foreground font-mono text-[10px]"
                    >
                      {node.subtitle}
                    </text>
                  </>
                ) : (
                  <text
                    x={node.width / 2}
                    y={node.height / 2 + 4}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[11px]"
                  >
                    {node.title}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
