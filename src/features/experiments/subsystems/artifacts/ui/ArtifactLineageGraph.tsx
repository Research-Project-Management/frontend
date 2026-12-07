'use client';

import React from 'react';
import type { ArtifactItem } from '../types/artifact.types';

interface ArtifactLineageGraphProps {
  artifact: ArtifactItem;
  onSelectRun?: (runId: string) => void;
}

export function ArtifactLineageGraph({
  artifact,
  onSelectRun,
}: ArtifactLineageGraphProps) {
  const links = artifact.runLinks ?? [];
  const producers = links.filter((l) => l.role === 'output');
  const consumers = links.filter((l) => l.role === 'input');

  const maxSide = Math.max(1, producers.length, consumers.length);
  const svgHeight = Math.max(92, maxSide * 38 + 20);
  const centerY = svgHeight / 2;

  return (
    <div className="rounded-md border border-border bg-muted/20 p-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 560 ${svgHeight}`}
          className="w-full min-w-[460px] h-auto select-none"
          role="img"
          aria-label={`Lineage graph for ${artifact.name}`}
        >
          {/* Producer Runs (Left) */}
          {producers.length === 0 ? (
            <g transform={`translate(12, ${centerY - 13})`}>
              <rect
                width="148"
                height="26"
                rx="4"
                className="fill-background stroke-border"
                strokeDasharray="3 3"
              />
              <text
                x="74"
                y="17"
                textAnchor="middle"
                className="fill-muted-foreground text-[10px]"
              >
                Uploaded source
              </text>
              <line
                x1="148"
                y1="13"
                x2="206"
                y2="13"
                className="stroke-border"
                strokeDasharray="3 3"
              />
            </g>
          ) : (
            producers.map((p, idx) => {
              const y =
                producers.length === 1
                  ? centerY - 13
                  : 12 + idx * ((svgHeight - 38) / Math.max(1, producers.length - 1));
              const label = p.run?.name ?? p.runId.slice(0, 8);
              return (
                <g
                  key={p.id || `${p.runId}-out`}
                  onClick={() => onSelectRun?.(p.runId)}
                  className={onSelectRun ? 'cursor-pointer' : undefined}
                >
                  <path
                    d={`M 160 ${y + 13} C 184 ${y + 13}, 184 ${centerY}, 206 ${centerY}`}
                    fill="none"
                    className="stroke-border"
                    strokeWidth="1.5"
                  />
                  <rect
                    x="12"
                    y={y}
                    width="148"
                    height="26"
                    rx="4"
                    className="fill-background stroke-border hover:stroke-foreground/40"
                  />
                  <text
                    x="86"
                    y={y + 16}
                    textAnchor="middle"
                    className="fill-foreground text-[10px] font-medium"
                  >
                    {label.length > 20 ? `${label.slice(0, 19)}…` : label}
                  </text>
                </g>
              );
            })
          )}

          {/* Center Artifact Node */}
          <g transform={`translate(206, ${centerY - 16})`}>
            <rect
              width="148"
              height="32"
              rx="4"
              className="fill-background stroke-foreground/40"
              strokeWidth="1.25"
            />
            <text
              x="74"
              y="14"
              textAnchor="middle"
              className="fill-foreground text-[10px] font-semibold"
            >
              {artifact.name.length > 18 ? `${artifact.name.slice(0, 17)}…` : artifact.name}
            </text>
            <text
              x="74"
              y="26"
              textAnchor="middle"
              className="fill-muted-foreground font-mono text-[9px]"
            >
              {artifact.kind} · {artifact.sha256 ? artifact.sha256.slice(0, 8) : 'meta'}
            </text>
          </g>

          {/* Consumer Runs (Right) */}
          {consumers.length === 0 ? (
            <g transform={`translate(400, ${centerY - 13})`}>
              <line
                x1="-46"
                y1="13"
                x2="0"
                y2="13"
                className="stroke-border"
                strokeDasharray="3 3"
              />
              <rect
                width="148"
                height="26"
                rx="4"
                className="fill-background stroke-border"
                strokeDasharray="3 3"
              />
              <text
                x="74"
                y="17"
                textAnchor="middle"
                className="fill-muted-foreground text-[10px]"
              >
                No downstream runs
              </text>
            </g>
          ) : (
            consumers.map((c, idx) => {
              const y =
                consumers.length === 1
                  ? centerY - 13
                  : 12 + idx * ((svgHeight - 38) / Math.max(1, consumers.length - 1));
              const label = c.run?.name ?? c.runId.slice(0, 8);
              return (
                <g
                  key={c.id || `${c.runId}-in`}
                  onClick={() => onSelectRun?.(c.runId)}
                  className={onSelectRun ? 'cursor-pointer' : undefined}
                >
                  <path
                    d={`M 354 ${centerY} C 378 ${centerY}, 378 ${y + 13}, 400 ${y + 13}`}
                    fill="none"
                    className="stroke-border"
                    strokeWidth="1.5"
                  />
                  <rect
                    x="400"
                    y={y}
                    width="148"
                    height="26"
                    rx="4"
                    className="fill-background stroke-border hover:stroke-foreground/40"
                  />
                  <text
                    x="474"
                    y={y + 16}
                    textAnchor="middle"
                    className="fill-foreground text-[10px] font-medium"
                  >
                    {label.length > 20 ? `${label.slice(0, 19)}…` : label}
                  </text>
                </g>
              );
            })
          )}
        </svg>
      </div>
    </div>
  );
}
