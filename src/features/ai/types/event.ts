import type {
  AgentErrorSource,
  AgentStopReason,
  EditorPatchItem,
  HitlInterrupt,
  ResponseWidget,
  SourceItem,
  TodoItem,
  ToolSpillMeta,
  AnswerEnvelope,
} from './message';

export type AiStreamEvent =
    | {
      type: 'meta';
      chatId?: string;
      traceId?: string;
      title?: string;
      agent?: string;
      intent?: string;
      sources?: SourceItem[];
      widgets?: ResponseWidget[];
      answer?: AnswerEnvelope;
    }
  | {
      type: 'block-start';
      index: number;
      blockType: 'text' | 'reasoning';
      seq?: number;
    }
  | {
      type: 'block-end';
      index: number;
      blockType: 'text' | 'reasoning';
      text?: string;
      seq?: number;
    }
  | {
      type: 'text-delta';
      delta: string;
      index?: number;
      seq?: number;
    }
  | {
      type: 'reasoning-delta';
      delta: string;
      index?: number;
      seq?: number;
    }
  | {
      type: 'todo-update';
      todos: TodoItem[];
      seq?: number;
    }
  | {
      type: 'agent-handoff';
      to: string;
      parallel?: boolean;
    }
  | {
      type: 'thinking';
      agent?: string;
    }
  | {
      type: 'agent-done';
      agent?: string;
      status: 'done' | 'error';
      stopReason?: AgentStopReason;
      errorSource?: AgentErrorSource;
      error?: string;
    }
  | {
      type: 'tool-start';
      tool: string;
      callId?: string;
      agent?: string;
      input?: Record<string, unknown>;
      seq?: number;
    }
  | {
      type: 'tool-end';
      tool: string;
      callId?: string;
      agent?: string;
      status: 'done' | 'error';
      output?: Record<string, unknown>;
      error?: string;
      spilled?: ToolSpillMeta;
      advisory?: string;
      count?: number;
      action?: string;
      widgets?: ResponseWidget[];
      seq?: number;
    }
  | {
      type: 'hitl-interrupt';
      interruptId: string;
      interrupts: HitlInterrupt[];
      raw?: unknown;
    }
  | {
      type: 'editor-patch-preview';
      agent?: string;
      patch: EditorPatchItem;
      totalPatches?: number;
    }
  | {
      type: 'error';
      message: string;
    }
  | {
      type: 'done';
    };
