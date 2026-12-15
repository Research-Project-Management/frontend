import type { MessageAttachment } from './message';

export interface AttachedSourcePayload {
  kind: 'library' | 'upload' | 'paper';
  title: string;
  source_id?: string | null;
  source_type?: 'upload' | 'file' | null;
  item_id?: string | null;
  file_id?: string | null;
  has_pdf?: boolean;
  indexed?: boolean;
  ephemeral?: boolean;
}

export type TurnMode = 'chat' | 'editor' | 'paper';
export type SearchMode = 'web' | 'scholar';
export type AutonomyLevel = 'supervised' | 'balanced' | 'autonomous';

export interface EditorTurnContext {
  pageId?: string | null;
  activeFileId?: string | null;
  activeFilePath?: string | null;
  filename?: string | null;
  fileContent?: string | null;
  selection?: string | null;
  cursorContext?: string | null;
  cursorLine?: number | null;
  cursorColumn?: number | null;
  selectionStartLine?: number | null;
  selectionEndLine?: number | null;
  selectionStartColumn?: number | null;
  selectionEndColumn?: number | null;
  contextBefore?: string | null;
  contextAfter?: string | null;
  currentSection?: string | null;
  currentEnvironment?: string | null;
  documentStructureSummary?: string | null;
  documentStructure?: string | Array<Record<string, unknown>> | null;
  compileErrors?: unknown;
  userSelection?: string | Record<string, unknown> | null;
}

export interface PaperTurnContext {
  paperId: string;
  paperTitle?: string;
  quotedPassage?: string;
  pageNumber?: number;
}

export interface ExperimentsTurnContext {
  scope: 'personal' | 'project';
  active_view: string;
  selected_group_id?: string | null;
  active_run_id?: string | null;
  selected_run_ids?: string[];
}

export interface ImageAttachmentPayload {
  name: string;
  data_url: string;
}

export interface ReaderViewportPageSnippet {
  page: number;
  section?: string | null;
  text: string;
}

export interface ReaderHighlightSnippet {
  page?: number | null;
  text: string;
  note?: string | null;
  color_label?: string | null;
}

export interface ReaderTabTurnContext {
  item_id?: string | null;
  paper_id?: string | null;
  source_id?: string | null;
  file_id?: string | null;
  title?: string | null;
  current_page?: number | null;
  ephemeral?: boolean;
  visible_pages?: ReaderViewportPageSnippet[];
  pages?: ReaderViewportPageSnippet[];
  highlights?: ReaderHighlightSnippet[];
}

export interface ReaderTurnContext {
  active_paper_id?: string | null;
  active_page?: number | null;
  tabs?: ReaderTabTurnContext[];
}

export interface TurnContext {
  mode?: TurnMode;
  spaceId?: string | null;
  chatId?: string | null;
  documentIds?: string[];
  attachedSources?: AttachedSourcePayload[];
  attachments?: MessageAttachment[];
  images?: ImageAttachmentPayload[];
  webSearchSites?: string[] | null;
  searchMode?: SearchMode | null;
  intentHint?: string | null;
  modelId?: string | null;
  autonomyLevel?: AutonomyLevel | null;
  planMode?: boolean;
  presetId?: string | null;
  activeModule?: string | null;
  experiments?: ExperimentsTurnContext;
  editor?: EditorTurnContext;
  paper?: PaperTurnContext;
  readerContext?: ReaderTurnContext;
}
