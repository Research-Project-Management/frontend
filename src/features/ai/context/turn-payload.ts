import type {
  EditorTurnContext,
  ExperimentsTurnContext,
  PaperTurnContext,
  ReaderTurnContext,
  SearchMode,
  TurnContext,
  TurnMode,
} from '../types/context';
import type { SpaceType } from '@/shared/types/space.types';
import {
  getRagDocumentId,
  sourceEntryToAttachedPayload,
  sourcesToAttachments,
  type SourceEntry,
} from './source.port';

export interface BuildTurnPayloadInput {
  mode: TurnMode;
  spaceId?: string | null;
  spaceType: SpaceType;
  chatId?: string | null;
  /** Sources in scope for RAG documentIds and attachedSources metadata (filtered to enabled). */
  sources?: readonly SourceEntry[];
  /** Optional separate source list for user-message attachment chips (defaults to `sources`). */
  attachmentSources?: readonly SourceEntry[];
  /** Extra RAG document IDs to merge and deduplicate with those derived from `sources`. */
  extraDocumentIds?: readonly string[] | null;
  webSearchEnabled?: boolean;
  webSearchSites?: readonly string[];
  /** Explicit override from external handoff prompts; `null` explicitly disables web search. */
  webSearchSitesOverride?: readonly string[] | null;
  paper?: PaperTurnContext;
  editor?: EditorTurnContext;
  activeModule?: string | null;
  experiments?: ExperimentsTurnContext;
  readerContext?: ReaderTurnContext;
  intentHint?: string | null;
  modelId?: string | null;
}

const SCHOLAR_MODE_MARKER = 'scholar';

const WEB_MODE_MARKER = 'web';

function normalizeModeMarkers(sites?: readonly string[] | null): Set<string> {
  return new Set(
    (sites ?? []).map((item) => item.trim().toLowerCase()).filter(Boolean),
  );
}

function isHybridSitesSelection(sites?: readonly string[] | null): boolean {
  const markers = normalizeModeMarkers(sites);
  return (
    markers.size === 2 &&
    markers.has(WEB_MODE_MARKER) &&
    markers.has(SCHOLAR_MODE_MARKER)
  );
}

function isScholarSitesSelection(sites?: readonly string[] | null): boolean {
  return Boolean(
    sites &&
      sites.length === 1 &&
      sites[0].trim().toLowerCase() === SCHOLAR_MODE_MARKER,
  );
}

/**
 * Resolve web search site restrictions for a turn.
 * - Explicit `override` takes precedence (`null` or empty disables web search).
 * - Scholar mode (`['scholar']`) uses `searchMode: 'scholar'` with no domain cage.
 * - Otherwise, when `enabled` is true, returns configured `sites` or `['*']` wildcard.
 * - When disabled, returns `undefined`.
 */
export function buildWebSearchSites(
  enabled: boolean,
  sites?: readonly string[],
  override?: readonly string[] | null,
): string[] | undefined {
  if (override !== undefined) {
    if (!override || override.length === 0 || isScholarSitesSelection(override)) {
      return undefined;
    }
    if (isHybridSitesSelection(override)) {
      return ['*'];
    }
    return [...override];
  }
  if (!enabled || isScholarSitesSelection(sites)) {
    return undefined;
  }
  if (isHybridSitesSelection(sites)) {
    return ['*'];
  }
  return sites && sites.length > 0 ? [...sites] : ['*'];
}

export function buildSearchMode(
  enabled: boolean,
  sites?: readonly string[],
  override?: readonly string[] | null,
): SearchMode | undefined {
  if (override !== undefined) {
    if (!override || override.length === 0) return undefined;
    if (isHybridSitesSelection(override)) return 'hybrid';
    return isScholarSitesSelection(override) ? 'scholar' : 'web';
  }
  if (!enabled) return undefined;
  if (isHybridSitesSelection(sites)) return 'hybrid';
  return isScholarSitesSelection(sites) ? 'scholar' : 'web';
}

/**
 * Assemble a normalized `TurnContext` payload from turn sources, web search settings,
 * and optional mode-specific context (`paper`, `editor`).
 */
export function buildTurnPayload(input: BuildTurnPayloadInput): TurnContext {
  const enabledSources = (input.sources ?? []).filter((s) => s.enabled);
  const imageSources = enabledSources.filter(
    (s) => s.sourceType === 'image' && Boolean(s.imageDataUrl),
  );
  const docSources = enabledSources.filter((s) => s.sourceType !== 'image');

  const documentIds = Array.from(
    new Set([
      ...(input.extraDocumentIds ?? []),
      ...docSources
        .map(getRagDocumentId)
        .filter((id): id is string => Boolean(id)),
    ]),
  ).filter(Boolean);

  const attachedSources = docSources.map(sourceEntryToAttachedPayload);
  const images = imageSources.map((s) => ({
    name: s.name,
    data_url: s.imageDataUrl as string,
  }));
  const attachments = sourcesToAttachments(
    input.attachmentSources ?? enabledSources,
  );
  const webSearchSites = buildWebSearchSites(
    Boolean(input.webSearchEnabled),
    input.webSearchSites,
    input.webSearchSitesOverride,
  );
  const searchMode = buildSearchMode(
    Boolean(input.webSearchEnabled),
    input.webSearchSites,
    input.webSearchSitesOverride,
  );

  return {
    mode: input.mode,
    spaceId: input.spaceId,
    spaceType: input.spaceType,
    chatId: input.chatId,
    documentIds: documentIds.length > 0 ? documentIds : undefined,
    attachedSources: attachedSources.length > 0 ? attachedSources : undefined,
    attachments: attachments.length > 0 ? attachments : undefined,
    images: images.length > 0 ? images : undefined,
    webSearchSites,
    ...(searchMode ? { searchMode } : {}),
    ...(input.paper ? { paper: input.paper } : {}),
    ...(input.editor ? { editor: input.editor } : {}),
    ...(input.activeModule ? { activeModule: input.activeModule } : {}),
    ...(input.experiments ? { experiments: input.experiments } : {}),
    ...(input.readerContext ? { readerContext: input.readerContext } : {}),
    ...(input.intentHint !== undefined ? { intentHint: input.intentHint } : {}),
    ...(input.modelId !== undefined ? { modelId: input.modelId } : {}),
  };
}
