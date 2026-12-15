'use client';

import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  Download,
  FileText,
  FlaskConical,
  FolderKanban,
  GitCompareArrows,
  Layers,
  Link2,
  ListChecks,
  MessageSquarePlus,
  Package,
  Pencil,
  Plug,
  RefreshCw,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { ToolMeta } from './tools.types';

export const EXTENDED_TOOL_META: Record<string, ToolMeta> = {
  // RAG & Web Search
  search_documents: {
    label: 'Searching documents',
    doneLabel: 'Searched documents',
    batchDoneLabel: (n) => `Searched documents (${n} queries)`,
    icon: Search,
    category: 'read',
  },
  web_search: {
    label: 'Searching web',
    doneLabel: 'Searched web',
    batchDoneLabel: (n) => `Searched web (${n} queries)`,
    icon: Search,
    category: 'read',
  },
  ask_user_question: {
    label: 'Asking for clarification',
    doneLabel: 'Clarified',
    icon: MessageSquarePlus,
    category: 'analyze',
  },
  exit_plan_mode: {
    label: 'Submitting plan for review',
    doneLabel: 'Plan reviewed',
    icon: ListChecks,
    category: 'analyze',
  },
  todo_write: {
    label: 'Updating task checklist',
    doneLabel: 'Updated task checklist',
    icon: ListChecks,
    category: 'update',
  },
  get_github_status: {
    label: 'Checking GitHub link',
    doneLabel: 'Checked GitHub link',
    icon: FolderKanban,
    category: 'read',
  },
  list_github_files: {
    label: 'Listing GitHub files',
    doneLabel: 'Listed GitHub files',
    icon: FolderKanban,
    category: 'read',
  },
  push_to_github: {
    label: 'Pushing to GitHub',
    doneLabel: 'Pushed to GitHub',
    icon: FolderKanban,
    category: 'update',
  },

  // Experiment Agent
  list_experiments: {
    label: 'Listing experiments',
    doneLabel: 'Listed experiments',
    icon: FlaskConical,
    category: 'read',
  },
  manage_experiment: {
    label: 'Updating experiment',
    doneLabel: 'Updated experiment',
    icon: FlaskConical,
    category: 'update',
  },
  manage_experiment_links: {
    label: 'Updating experiment links',
    doneLabel: 'Updated experiment links',
    icon: Link2,
    category: 'update',
  },
  query_runs: {
    label: 'Querying runs',
    doneLabel: 'Queried runs',
    batchDoneLabel: (n) => `Queried runs (${n} searches)`,
    icon: Search,
    category: 'read',
  },
  inspect_run: {
    label: 'Inspecting run',
    doneLabel: 'Inspected run',
    batchDoneLabel: (n) => `Inspected ${n} runs`,
    icon: Activity,
    category: 'read',
  },
  log_or_update_run: {
    label: 'Logging run',
    doneLabel: 'Logged run',
    batchDoneLabel: (n) => `Logged ${n} runs`,
    icon: Pencil,
    category: 'create',
  },
  govern_run_lifecycle: {
    label: 'Updating run lifecycle',
    doneLabel: 'Updated run lifecycle',
    icon: Shield,
    category: 'update',
  },
  compare_runs: {
    label: 'Comparing runs',
    doneLabel: 'Compared runs',
    icon: GitCompareArrows,
    category: 'analyze',
  },
  analyze_statistical_rigor: {
    label: 'Analyzing statistical rigor',
    doneLabel: 'Analyzed statistical rigor',
    icon: BarChart3,
    category: 'analyze',
  },
  export_experiment_assets: {
    label: 'Exporting experiment assets',
    doneLabel: 'Exported experiment assets',
    icon: Download,
    category: 'read',
  },
  check_page_drift: {
    label: 'Checking page drift',
    doneLabel: 'Checked page drift',
    icon: AlertTriangle,
    category: 'analyze',
  },
  sync_assets_to_page: {
    label: 'Syncing assets to page',
    doneLabel: 'Synced assets to page',
    icon: RefreshCw,
    category: 'update',
  },
  manage_artifacts_and_lineage: {
    label: 'Managing artifacts & lineage',
    doneLabel: 'Managed artifacts & lineage',
    icon: Layers,
    category: 'update',
  },
  manage_protocols: {
    label: 'Managing protocols',
    doneLabel: 'Managed protocols',
    icon: ListChecks,
    category: 'update',
  },
  manage_sweeps: {
    label: 'Managing hyperparameter sweeps',
    doneLabel: 'Managed hyperparameter sweeps',
    icon: SlidersHorizontal,
    category: 'update',
  },
  manage_reproducibility_capsules: {
    label: 'Managing reproducibility capsules',
    doneLabel: 'Managed reproducibility capsules',
    icon: Package,
    category: 'create',
  },

  // Shared & Extension Tools
  read_spill: {
    label: 'Reading tool output',
    doneLabel: 'Read tool output',
    icon: FileText,
    category: 'read',
  },
  remember_preference: {
    label: 'Saving preference',
    doneLabel: 'Saved preference',
    icon: Brain,
    category: 'update',
  },
  load_skill: {
    label: 'Loading skill instructions',
    doneLabel: 'Loaded skill instructions',
    icon: Sparkles,
    category: 'read',
  },
  list_space_mcp_tools: {
    label: 'Listing MCP tools',
    doneLabel: 'Listed MCP tools',
    icon: Plug,
    category: 'read',
  },
  call_space_mcp_tool: {
    label: 'Calling MCP tool',
    doneLabel: 'Called MCP tool',
    icon: Plug,
    category: 'analyze',
  },
};
