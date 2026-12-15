import type { LucideIcon } from 'lucide-react';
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
