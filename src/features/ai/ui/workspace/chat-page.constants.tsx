import React from 'react';
import { CompanionHero } from '../parts/CompanionHero';

export const PERSONAL_SUGGESTIONS = [
  {
    id: 'p1',
    text: 'Search my personal Library and compare methods across saved papers',
  },
  {
    id: 'p2',
    text: 'Outline a LaTeX literature review draft from my saved papers',
  },
  {
    id: 'p3',
    text: 'Design an experiment protocol with datasets, baselines, and metrics',
  },
  {
    id: 'p4',
    text: 'Review my upcoming tasks and priorities across my projects',
  },
];

export const WORKSPACE_SUGGESTIONS = [
  {
    id: '1',
    text: 'Audit project progress, overdue work items, and workload balance',
  },
  {
    id: '2',
    text: 'Compare methods and key findings across papers in this Library',
  },
  {
    id: '3',
    text: 'Summarize experiment baselines, datasets, and metrics into a LaTeX table',
  },
  {
    id: '4',
    text: 'Create a structured LaTeX paper draft with citations from saved sources',
  },
];

export function EmptyConversation() {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-4">
      <CompanionHero />
    </div>
  );
}
