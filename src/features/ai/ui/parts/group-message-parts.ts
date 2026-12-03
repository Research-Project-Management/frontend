import type { MessagePart, SourceItem } from '../../types/message';
import type { TracePartData } from './ToolPart';

export type RenderSegment =
  | { kind: 'trace'; items: TracePartData[] }
  | { kind: 'part'; part: MessagePart };

export function groupPartsChronologically(
  parts: readonly MessagePart[],
): RenderSegment[] {
  const segments: RenderSegment[] = [];
  let traceBuffer: TracePartData[] = [];
  let deferredWidgets: MessagePart[] = [];
  const collectedSources: SourceItem[] = [];

  const hasPatches = parts.some(
    (p) =>
      p.type === 'widgets' &&
      p.widgets.some(
        (w) => w.type === 'editor_patches' && (w.patches?.length ?? 0) > 0,
      ),
  );

  const flushTraceAndWidgets = () => {
    if (traceBuffer.length > 0) {
      segments.push({ kind: 'trace', items: traceBuffer });
      traceBuffer = [];
    }
    if (deferredWidgets.length > 0) {
      for (const w of deferredWidgets) {
        segments.push({ kind: 'part', part: w });
      }
      deferredWidgets = [];
    }
  };

  for (const part of parts) {
    if (part.type === 'sources') {
      collectedSources.push(...part.sources);
      continue;
    }
    if (part.type === 'tool' || part.type === 'agent-handoff') {
      if (
        hasPatches &&
        part.type === 'tool' &&
        part.toolName === 'propose_edit'
      ) {
        continue;
      }
      traceBuffer.push(part);
    } else if (part.type === 'widgets' && traceBuffer.length > 0) {
      deferredWidgets.push(part);
    } else {
      flushTraceAndWidgets();
      segments.push({ kind: 'part', part });
    }
  }
  flushTraceAndWidgets();

  if (collectedSources.length > 0) {
    const sourcesSegment: RenderSegment = {
      kind: 'part',
      part: { type: 'sources', sources: collectedSources },
    };
    const firstTextIdx = segments.findIndex(
      (s) => s.kind === 'part' && s.part.type === 'text',
    );
    if (firstTextIdx !== -1) {
      segments.splice(firstTextIdx, 0, sourcesSegment);
    } else {
      segments.push(sourcesSegment);
    }
  }

  return segments;
}
