'use client';

import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Clock,
  Download,
  FilePlus,
  FileText,
  FlaskConical,
  FolderKanban,
  GitCompareArrows,
  Layers,
  Link2,
  ListChecks,
  ListTodo,
  MessageSquare,
  MessageSquarePlus,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  SlidersHorizontal,
  Tag,
  Trash2,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { MessagePart } from '../../types/message';

export type ToolCategory = 'read' | 'create' | 'update' | 'delete' | 'analyze';

export interface ToolMeta {
  /** Active progressive label shown while `status === 'calling'` */
  label: string;
  /** Past-tense label shown once `status === 'done'` */
  doneLabel: string;
  /** Plural past-tense summary when consecutive calls of the same tool are grouped */
  batchDoneLabel?: (count: number) => string;
  icon: LucideIcon;
  category: ToolCategory;
}

export type ToolPartData = Extract<MessagePart, { type: 'tool' }>;

export const TOOL_META: Record<string, ToolMeta> = {
  // Editor Agent (LaTeX Pages)
  list_files: {
    label: 'Listing files',
    doneLabel: 'Listed files',
    icon: FileText,
    category: 'read',
  },
  read_file: {
    label: 'Reading file',
    doneLabel: 'Read file',
    batchDoneLabel: (n) => `Read ${n} files`,
    icon: BookOpen,
    category: 'read',
  },
  get_outline_and_symbols: {
    label: 'Inspecting symbols',
    doneLabel: 'Inspected symbols',
    icon: FileText,
    category: 'analyze',
  },
  search_pages: {
    label: 'Searching pages',
    doneLabel: 'Searched pages',
    batchDoneLabel: (n) => `Ran ${n} page searches`,
    icon: Search,
    category: 'read',
  },
  inspect_citations: {
    label: 'Inspecting citations',
    doneLabel: 'Inspected citations',
    icon: BookOpen,
    category: 'read',
  },
  validate_citations: {
    label: 'Validating bibliography',
    doneLabel: 'Validated bibliography',
    icon: AlertTriangle,
    category: 'analyze',
  },
  lint_pages: {
    label: 'Checking LaTeX',
    doneLabel: 'Checked LaTeX',
    icon: Settings2,
    category: 'analyze',
  },
  compile_page: {
    label: 'Compiling LaTeX',
    doneLabel: 'Compiled LaTeX',
    icon: Settings2,
    category: 'analyze',
  },
  get_word_count: {
    label: 'Counting words',
    doneLabel: 'Counted words',
    icon: BarChart3,
    category: 'analyze',
  },
  list_review_comments: {
    label: 'Reading comments',
    doneLabel: 'Read comments',
    icon: MessageSquare,
    category: 'read',
  },
  scan_citation_gaps: {
    label: 'Scanning citation gaps',
    doneLabel: 'Scanned citation gaps',
    icon: BookOpen,
    category: 'analyze',
  },
  audit_page_structure: {
    label: 'Auditing structure',
    doneLabel: 'Audited structure',
    icon: FileText,
    category: 'analyze',
  },
  propose_edit: {
    label: 'Proposing edit',
    doneLabel: 'Proposed edit',
    batchDoneLabel: (n) => `Proposed ${n} edits`,
    icon: Pencil,
    category: 'update',
  },
  create_page: {
    label: 'Creating page',
    doneLabel: 'Created page',
    batchDoneLabel: (n) => `Created ${n} pages`,
    icon: FilePlus,
    category: 'create',
  },
  add_bibtex_entries: {
    label: 'Adding BibTeX',
    doneLabel: 'Added BibTeX',
    icon: FilePlus,
    category: 'create',
  },
  resolve_citation: {
    label: 'Resolving citation',
    doneLabel: 'Resolved citation',
    batchDoneLabel: (n) => `Resolved ${n} citations`,
    icon: BookOpen,
    category: 'create',
  },
  sync_library_citations: {
    label: 'Syncing bibliography',
    doneLabel: 'Synced bibliography',
    icon: FolderKanban,
    category: 'update',
  },
  create_review_suggestion: {
    label: 'Suggesting edit',
    doneLabel: 'Suggested edit',
    batchDoneLabel: (n) => `Suggested ${n} edits`,
    icon: Pencil,
    category: 'update',
  },

  // Library Agent
  search_items: {
    label: 'Searching library',
    doneLabel: 'Searched library',
    batchDoneLabel: (n) => `Searched library (${n} queries)`,
    icon: Search,
    category: 'read',
  },
  library_stats: {
    label: 'Checking library stats',
    doneLabel: 'Checked library stats',
    icon: BarChart3,
    category: 'analyze',
  },
  get_item: {
    label: 'Inspecting paper',
    doneLabel: 'Inspected paper',
    batchDoneLabel: (n) => `Inspected ${n} papers`,
    icon: BookOpen,
    category: 'read',
  },
  audit_library: {
    label: 'Auditing library',
    doneLabel: 'Audited library',
    icon: AlertTriangle,
    category: 'analyze',
  },
  cite_items: {
    label: 'Formatting citations',
    doneLabel: 'Formatted citations',
    icon: FileText,
    category: 'read',
  },
  add_paper: {
    label: 'Adding paper',
    doneLabel: 'Added paper',
    batchDoneLabel: (n) => `Added ${n} papers`,
    icon: FilePlus,
    category: 'create',
  },
  manage_collection: {
    label: 'Updating collection',
    doneLabel: 'Updated collection',
    icon: FolderKanban,
    category: 'update',
  },
  organize_item: {
    label: 'Organizing paper',
    doneLabel: 'Organized paper',
    batchDoneLabel: (n) => `Organized ${n} papers`,
    icon: Tag,
    category: 'update',
  },
  save_note: {
    label: 'Saving note',
    doneLabel: 'Saved note',
    batchDoneLabel: (n) => `Saved ${n} notes`,
    icon: Pencil,
    category: 'create',
  },
  trash_items: {
    label: 'Moving papers to trash',
    doneLabel: 'Moved papers to trash',
    icon: Trash2,
    category: 'delete',
  },
  merge_duplicates: {
    label: 'Merging duplicates',
    doneLabel: 'Merged duplicates',
    icon: FolderKanban,
    category: 'delete',
  },

  // Project Agent (Work Items, Projects, Members & Analytics)
  list_work_items: {
    label: 'Listing work items',
    doneLabel: 'Listed work items',
    icon: ListTodo,
    category: 'read',
  },
  get_my_work_items: {
    label: 'Fetching my work items',
    doneLabel: 'Fetched my work items',
    icon: ListTodo,
    category: 'read',
  },
  get_work_item: {
    label: 'Inspecting work item',
    doneLabel: 'Inspected work item',
    batchDoneLabel: (n) => `Inspected ${n} work items`,
    icon: ListTodo,
    category: 'read',
  },
  summarize_member_work_items: {
    label: 'Summarizing workload',
    doneLabel: 'Summarized workload',
    icon: BarChart3,
    category: 'analyze',
  },
  create_work_item: {
    label: 'Creating work item',
    doneLabel: 'Created work item',
    batchDoneLabel: (n) => `Created ${n} work items`,
    icon: Plus,
    category: 'create',
  },
  update_work_item: {
    label: 'Updating work item',
    doneLabel: 'Updated work item',
    batchDoneLabel: (n) => `Updated ${n} work items`,
    icon: Pencil,
    category: 'update',
  },
  assign_work_item: {
    label: 'Assigning work item',
    doneLabel: 'Assigned work item',
    batchDoneLabel: (n) => `Assigned ${n} work items`,
    icon: User,
    category: 'update',
  },
  delete_work_item: {
    label: 'Deleting work item',
    doneLabel: 'Deleted work item',
    batchDoneLabel: (n) => `Deleted ${n} work items`,
    icon: Trash2,
    category: 'delete',
  },
  add_work_item_comment: {
    label: 'Adding comment',
    doneLabel: 'Added comment',
    batchDoneLabel: (n) => `Added ${n} comments`,
    icon: MessageSquare,
    category: 'create',
  },
  list_projects: {
    label: 'Listing projects',
    doneLabel: 'Listed projects',
    icon: FolderKanban,
    category: 'read',
  },
  get_project_overview: {
    label: 'Checking project overview',
    doneLabel: 'Checked project overview',
    icon: BarChart3,
    category: 'read',
  },
  update_project: {
    label: 'Updating project',
    doneLabel: 'Updated project',
    icon: FolderKanban,
    category: 'update',
  },
  list_members: {
    label: 'Listing members',
    doneLabel: 'Listed members',
    icon: Users,
    category: 'read',
  },
  add_project_member: {
    label: 'Adding member',
    doneLabel: 'Added member',
    batchDoneLabel: (n) => `Added ${n} members`,
    icon: User,
    category: 'create',
  },
  remove_project_member: {
    label: 'Removing member',
    doneLabel: 'Removed member',
    batchDoneLabel: (n) => `Removed ${n} members`,
    icon: User,
    category: 'delete',
  },
  update_member_role: {
    label: 'Updating member role',
    doneLabel: 'Updated member role',
    icon: Shield,
    category: 'update',
  },
  get_workspace_activity: {
    label: 'Reading activity feed',
    doneLabel: 'Read activity feed',
    icon: Clock,
    category: 'read',
  },
  list_labels: {
    label: 'Listing labels',
    doneLabel: 'Listed labels',
    icon: Tag,
    category: 'read',
  },
  create_label: {
    label: 'Creating label',
    doneLabel: 'Created label',
    batchDoneLabel: (n) => `Created ${n} labels`,
    icon: Tag,
    category: 'create',
  },
  delete_label: {
    label: 'Deleting label',
    doneLabel: 'Deleted label',
    batchDoneLabel: (n) => `Deleted ${n} labels`,
    icon: Tag,
    category: 'delete',
  },
  get_workload_distribution: {
    label: 'Analyzing workload',
    doneLabel: 'Analyzed workload',
    icon: BarChart3,
    category: 'analyze',
  },
  get_overdue_report: {
    label: 'Checking overdue items',
    doneLabel: 'Checked overdue items',
    icon: AlertTriangle,
    category: 'analyze',
  },
  audit_project_health: {
    label: 'Auditing project health',
    doneLabel: 'Audited project health',
    icon: Shield,
    category: 'analyze',
  },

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
};

export const CATEGORY_SURFACE: Record<ToolCategory, string> = {
  read: 'bg-primary/10 text-primary',
  create: 'bg-success/10 text-success',
  update: 'bg-warning/10 text-warning',
  delete: 'bg-destructive/10 text-destructive',
  analyze: 'bg-muted text-foreground',
};

export function getToolMeta(toolName: string): ToolMeta {
  const known = TOOL_META[toolName];
  if (known) return known;

  const lower = (toolName || '').toLowerCase();
  const label = 'Space action';

  if (lower.includes('delete') || lower.includes('remove')) {
    return { label, doneLabel: label, icon: Trash2, category: 'delete' };
  }
  if (lower.includes('create') || lower.includes('add')) {
    return { label, doneLabel: label, icon: Plus, category: 'create' };
  }
  if (lower.includes('update') || lower.includes('edit')) {
    return { label, doneLabel: label, icon: Pencil, category: 'update' };
  }
  if (lower.includes('search') || lower.includes('find')) {
    return { label, doneLabel: label, icon: Search, category: 'read' };
  }
  return { label, doneLabel: label, icon: Settings2, category: 'read' };
}

export function getToolDisplayLabel(
  toolName: string,
  status: ToolPartData['status'],
): string {
  const meta = getToolMeta(toolName);
  return status === 'done' ? meta.doneLabel : meta.label;
}
