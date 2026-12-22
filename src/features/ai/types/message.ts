export type FluxMessageRole = 'user' | 'assistant' | 'system';

export type AgentStopReason =
  | 'completed'
  | 'timed_out'
  | 'cancelled'
  | 'max_steps'
  | 'interrupted'
  | 'error';

export type AgentErrorSource =
  | 'upstream_llm'
  | 'backend_api'
  | 'tool'
  | 'internal';

export interface ToolSpillMeta {
  spillId: string;
  totalChars: number;
  omittedChars: number;
}

export interface MessageAttachment {
  id: string;
  name: string;
  size?: number;
  type?: string;
  sourceType?: 'library' | 'upload' | 'paper' | 'image';
  imageDataUrl?: string;
  itemId?: string;
  fileId?: string;
  hasPdf?: boolean;
  indexed?: boolean;
}

export interface SourceItem {
  index?: number;
  id?: string;
  evidence_id?: string;
  source_version?: string;
  locator?: string;
  evidence_type?: string;
  source?: string;
  title?: string;
  url?: string;
  snippet?: string;
  page?: number;
  authors?: string;
  year?: string | number;
  sourceType?: string;
}

export type AnswerBlockType =
  | 'paragraph'
  | 'bullets'
  | 'steps'
  | 'table'
  | 'code'
  | 'quote'
  | 'callout'
  | 'question';

export interface AnswerBlock {
  id: string;
  type: AnswerBlockType;
  content: unknown;
  claim_ids?: string[];
}

export interface AnswerEnvelope {
  schema_version: 'chat.answer.v1';
  stance:
    | 'supported'
    | 'mixed'
    | 'insufficient_evidence'
    | 'refused'
    | 'needs_clarification';
  summary: string;
  blocks: AnswerBlock[];
  claims?: Array<{ id: string; text: string; support: string; citation_ids?: string[] }>;
  citations?: SourceItem[];
  uncertainty?: { level: string; reason: string; user_action: string } | null;
  follow_up?: { kind: string; question?: string | null; options?: string[] } | null;
}

export type HitlInterruptKind = 'approval' | 'clarification';

export interface TodoItem {
  content: string;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface ClarificationOption {
  label: string;
  description?: string;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  header?: string;
  options?: ClarificationOption[];
  multiSelect?: boolean;
}

export interface HitlInterrupt {
  id: string;
  kind?: HitlInterruptKind;
  tool?: string;
  description?: string;
  args?: Record<string, unknown>;
  questions?: ClarificationQuestion[];
  allowedDecisions?: Array<'approve' | 'reject' | 'edit'>;
  raw?: unknown;
}

export interface HitlDecision {
  decision: 'approve' | 'reject' | 'edit';
  interruptId?: string;
  editedArgs?: Record<string, unknown>;
  reason?: string;
}

export interface WorkItemItem {
  id?: string;
  title: string;
  priority?: string;
  assignee?: string;
  dueDate?: string | null;
  isOverdue?: boolean;
  completed?: boolean;
  project?: {
    name: string;
    avatar?: string;
  } | null;
}

export interface WorkItemOverviewWidget {
  type: 'work_item_overview';
  title: string;
  subtitle?: string;
  total: number;
  done: number;
  inProgress: number;
  overdue: number;
  groups: Array<{
    label: string;
    workItems: WorkItemItem[];
  }>;
}

export interface MetricSummaryWidget {
  type: 'metric_summary';
  title: string;
  metrics: Array<{
    label: string;
    value: string | number;
    tone?: 'default' | 'good' | 'warn' | 'bad';
  }>;
}

export interface EditorPatchItem {
  id: string;
  fileId?: string | null;
  filePath: string;
  kind?: 'replace' | 'insert_preamble' | 'insert_after' | 'insert_before';
  title: string;
  rationale?: string;
  searchText: string;
  replaceText: string;
  fromLine?: number;
  toLine?: number;
  matchStrategy?: 'exact' | 'normalized_whitespace' | 'preamble';
  warnings?: string[];
}

export interface ProvenanceItem {
  repo: string;
  path: string;
  commitSha: string;
  url: string;
}

export interface EditorPatchesWidget {
  type: 'editor_patches';
  title: string;
  patches: EditorPatchItem[];
  provenance?: ProvenanceItem[];
  streaming?: boolean;
}

export interface RevertibleTurnItem {
  mutation_id?: string;
  tool?: string;
  entity_type?: string;
  entity_id: string;
  label?: string;
  summary?: string;
  agent?: string;
}

export interface RevertibleTurnWidget {
  type: 'revertible_turn';
  title: string;
  data: {
    traceId: string;
    spaceId?: string;
    count: number;
    items: RevertibleTurnItem[];
  };
}

export type ResponseWidget =
  | WorkItemOverviewWidget
  | MetricSummaryWidget
  | EditorPatchesWidget
  | RevertibleTurnWidget;

export interface AgentAction {
  type:
    | 'tool_start'
    | 'tool_end'
    | 'tool_call'
    | 'agent_handoff'
    | 'agent_done'
    | 'thinking';
  tool?: string;
  agent?: string;
  status?: 'calling' | 'done' | 'error';
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  needs_confirm?: boolean;
  error?: string;
  from?: string;
  to?: string;
  parallel?: boolean;
  request?: string;
  success?: boolean;
  count?: number;
  action?: string;
  widgets?: ResponseWidget[];
}

export type MessagePart =
  | { type: 'text'; text: string; streaming?: boolean }
  | { type: 'reasoning'; text: string; streaming?: boolean }
  | {
      type: 'tool';
      toolCallId: string;
      toolName: string;
      agent?: string;
      status: 'calling' | 'done' | 'error';
      input?: Record<string, unknown>;
      output?: Record<string, unknown>;
      error?: string;
      spilled?: ToolSpillMeta;
      advisory?: string;
    }
  | {
      type: 'agent-handoff';
      to: string;
      parallel?: boolean;
      status: 'calling' | 'done' | 'error';
      stopReason?: AgentStopReason;
      errorSource?: AgentErrorSource;
    }
  | {
      type: 'hitl';
      interruptId: string;
      interrupts: HitlInterrupt[];
      status: 'pending' | 'submitting' | 'approved' | 'rejected';
      reason?: string;
    }
  | { type: 'sources'; sources: SourceItem[] }
  | { type: 'widgets'; widgets: ResponseWidget[] }
  | { type: 'todo'; todos: TodoItem[] };

export interface SelectionContextSnapshot {
  filename: string;
  startLine: number;
  endLine: number;
  text?: string;
}

export interface FluxMessage {
  id: string;
  role: FluxMessageRole;
  content: string;
  parts: MessagePart[];
  attachments?: MessageAttachment[];
  sources?: SourceItem[];
  actions?: AgentAction[];
  widgets?: ResponseWidget[];
  agent?: string;
  traceId?: string;
  stopReason?: AgentStopReason;
  errorSource?: AgentErrorSource;
  createdAt?: string;
  selectionContext?: SelectionContextSnapshot;
  answer?: AnswerEnvelope;
}
