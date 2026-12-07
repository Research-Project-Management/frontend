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
      nodesep: 14,
      ranksep: 52,
      marginx: 16,
      marginy: 14,
    });
    g.setDefaultEdgeLabel(() => ({}));

    const nodes = new Map<string, DagNodeMeta>();
    const centerId = `art:${artifact.id}`;
    const centerMeta: DagNodeMeta = {
      id: centerId,
      kind: 'artifact',
      title: artifact.name,
      subtitle: `${artifact.kind} · ${artifact.sha256 ? artifact.sha256.slice(0, 8) : 'meta'}`,
      width: 152,
      height: 34,
    };
    nodes.set(centerId, centerMeta);
    g.setNode(centerId, { width: centerMeta.width, height: centerMeta.height });

    if (producers.length === 0) {
      const srcId = 'placeholder:src';
      const meta: DagNodeMeta = {
        id: srcId,
        kind: 'placeholder',
        title: 'Uploaded source',
        width: 144,
        height: 26,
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
          runId: p.runId,
          width: 148,
          height: 28,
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
        width: 144,
        height: 26,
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
          runId: c.runId,
          width: 148,
          height: 28,
        };
        nodes.set(nid, meta);
        g.setNode(nid, { width: meta.width, height: meta.height });
        g.setEdge(centerId, nid);
      }
    }

    layout(g);

    const graphLabel = g.graph();
    const width = Math.max(540, Math.ceil(graphLabel.width ?? 540));
    const height = Math.max(88, Math.ceil(graphLabel.height ?? 88));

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
    <div className="rounded-md border border-border bg-muted/20 p-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${dagModel.width} ${dagModel.height}`}
          className="w-full min-w-[460px] h-auto select-none"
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
                strokeWidth={edge.isDashed ? '1' : '1.5'}
                strokeDasharray={edge.isDashed ? '3 3' : undefined}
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
                onClick={() => {
                  if (node.runId) onSelectRun?.(node.runId);
                }}
                className={clickable ? 'cursor-pointer' : undefined}
              >
                <rect
                  width={node.width}
                  height={node.height}
                  rx="4"
                  className={
                    isCenter
                      ? 'fill-background stroke-foreground/45'
                      : isPlaceholder
                        ? 'fill-background stroke-border'
                        : 'fill-background stroke-border hover:stroke-foreground/40'
                  }
                  strokeWidth={isCenter ? '1.25' : '1'}
                  strokeDasharray={isPlaceholder ? '3 3' : undefined}
                />
                {isCenter ? (
                  <>
                    <text
                      x={node.width / 2}
                      y="14"
                      textAnchor="middle"
                      className="fill-foreground text-[10px] font-semibold"
                    >
                      {node.title.length > 18
                        ? `${node.title.slice(0, 17)}…`
                        : node.title}
                    </text>
                    <text
                      x={node.width / 2}
                      y="26"
                      textAnchor="middle"
                      className="fill-muted-foreground font-mono text-[9px]"
                    >
                      {node.subtitle}
                    </text>
                  </>
                ) : (
                  <text
                    x={node.width / 2}
                    y={node.height / 2 + 3.5}
                    textAnchor="middle"
                    className={
                      isPlaceholder
                        ? 'fill-muted-foreground text-[10px]'
                        : 'fill-foreground text-[10px] font-medium'
                    }
                  >
                    {node.title.length > 20
                      ? `${node.title.slice(0, 19)}…`
                      : node.title}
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
