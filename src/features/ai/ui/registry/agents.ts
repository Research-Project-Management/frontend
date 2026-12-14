export interface AgentMeta {
  readonly label: string;
  readonly activityLabel: string;
}

export const AGENT_META: Readonly<Record<string, AgentMeta>> = {
  library_agent: {
    label: 'Library',
    activityLabel: 'Searching library…',
  },
  library: {
    label: 'Library',
    activityLabel: 'Searching library…',
  },
  rag_agent: {
    label: 'Documents',
    activityLabel: 'Reading documents…',
  },
  rag: {
    label: 'Documents',
    activityLabel: 'Reading documents…',
  },
  web_search_agent: {
    label: 'Web Search',
    activityLabel: 'Searching web…',
  },
  web_search: {
    label: 'Web Search',
    activityLabel: 'Searching web…',
  },
  project_agent: {
    label: 'Project',
    activityLabel: 'Checking project space…',
  },
  project: {
    label: 'Project',
    activityLabel: 'Checking project space…',
  },
  editor_agent: {
    label: 'Editor',
    activityLabel: 'Analyzing document…',
  },
  editor: {
    label: 'Editor',
    activityLabel: 'Analyzing document…',
  },
  experiment_agent: {
    label: 'Experiments',
    activityLabel: 'Analyzing experiments…',
  },
  experiment: {
    label: 'Experiments',
    activityLabel: 'Analyzing experiments…',
  },
};

export function getAgentActivityLabel(target: string): string {
  const first = target.split(',')[0]?.trim().toLowerCase() ?? '';
  return AGENT_META[first]?.activityLabel ?? 'Working…';
}

export function getAgentDisplayLabel(target: string): string {
  const first = target.split(',')[0]?.trim().toLowerCase() ?? '';
  return AGENT_META[first]?.label ?? 'Assistant';
}
