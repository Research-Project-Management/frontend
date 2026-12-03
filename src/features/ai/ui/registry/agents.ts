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
    activityLabel: 'Checking project workspace…',
  },
  project: {
    label: 'Project',
    activityLabel: 'Checking project workspace…',
  },
  editor_agent: {
    label: 'Editor',
    activityLabel: 'Analyzing manuscript…',
  },
  editor: {
    label: 'Editor',
    activityLabel: 'Analyzing manuscript…',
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
