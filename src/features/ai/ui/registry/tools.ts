'use client';

import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Clock,
  FilePlus,
  FileText,
  Flag,
  FolderKanban,
  GitCompareArrows,
  Link2,
  ListChecks,
  ListTodo,
  MessageSquare,
  MessageSquarePlus,
  Pencil,
  Plus,
  Search,
  Settings2,
  Shield,
  Table2,
  Tag,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { EXTENDED_TOOL_META } from './tools-workspace';
import type { ToolCategory, ToolMeta, ToolPartData } from './tools.types';

export type { ToolCategory, ToolMeta, ToolPartData };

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
  insert_results_table: {
    label: 'Inserting results table',
    doneLabel: 'Inserted results table',
    icon: Table2,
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
  restore_items: {
    label: 'Restoring papers',
    doneLabel: 'Restored papers',
    batchDoneLabel: (n) => `Restored ${n} papers`,
    icon: BookOpen,
    category: 'update',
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
  add_papers: {
    label: 'Adding papers',
    doneLabel: 'Added papers',
    batchDoneLabel: (n) => `Added ${n} batches of papers`,
    icon: FilePlus,
    category: 'create',
  },
  compare_items: {
    label: 'Comparing papers',
    doneLabel: 'Compared papers',
    icon: GitCompareArrows,
    category: 'analyze',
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
  get_project_activity: {
    label: 'Reading project activity',
    doneLabel: 'Read project activity',
    icon: Clock,
    category: 'read',
  },
  get_member_contributions: {
    label: 'Analyzing contributions',
    doneLabel: 'Analyzed contributions',
    icon: Users,
    category: 'analyze',
  },
  get_weekly_report: {
    label: 'Compiling weekly report',
    doneLabel: 'Compiled weekly report',
    icon: BarChart3,
    category: 'analyze',
  },
  list_milestones: {
    label: 'Listing milestones',
    doneLabel: 'Listed milestones',
    icon: Flag,
    category: 'read',
  },
  create_milestone: {
    label: 'Creating milestone',
    doneLabel: 'Created milestone',
    icon: Flag,
    category: 'create',
  },
  update_milestone: {
    label: 'Updating milestone',
    doneLabel: 'Updated milestone',
    icon: Flag,
    category: 'update',
  },
  link_milestone_work_items: {
    label: 'Linking milestone items',
    doneLabel: 'Linked milestone items',
    icon: Link2,
    category: 'update',
  },
  list_work_item_relations: {
    label: 'Checking item relations',
    doneLabel: 'Checked item relations',
    icon: Link2,
    category: 'read',
  },
  add_work_item_relation: {
    label: 'Linking work items',
    doneLabel: 'Linked work items',
    icon: Link2,
    category: 'create',
  },
  remove_work_item_relation: {
    label: 'Unlinking work items',
    doneLabel: 'Unlinked work items',
    icon: Link2,
    category: 'delete',
  },
  list_project_states: {
    label: 'Listing workflow states',
    doneLabel: 'Listed workflow states',
    icon: ListChecks,
    category: 'read',
  },
  list_status_updates: {
    label: 'Reading status updates',
    doneLabel: 'Read status updates',
    icon: MessageSquare,
    category: 'read',
  },
  create_status_update: {
    label: 'Posting status update',
    doneLabel: 'Posted status update',
    icon: MessageSquarePlus,
    category: 'create',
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
  ...EXTENDED_TOOL_META,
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
