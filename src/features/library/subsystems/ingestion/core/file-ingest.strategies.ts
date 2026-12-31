import {
  executeLibraryIngestion,
  pollIngestionRunCompletion,
  lookupAcademicIdentifierDirect,
  fetchIngestionRunProgress,
} from '@/features/library/subsystems/ingestion/sdk/ingestion.queries';
import {
  uploadLibraryFileMultipart,
  deleteUnattachedLibraryFile,
  type UploadedMultipartFile,
} from '@/features/library/sdk/queries/attachments.queries';
import { cleanFilenameToTitle } from '@/features/library/domain/metadata/mapper';
import { computeEdgeFileSha256, sniffPdfEdgeIdentifier } from '@/features/library/domain/identifiers';
import type { ProcessModalStoreApi } from '@/features/library/types/ingestion.types';
import { asRecord, getStringField, isRecord } from '@/features/library/domain/type-guards';
import {
  BatchFlowManager,
  computeAdaptiveUploadConcurrency,
  type BatchTask,
} from './batch-flow.manager';

export { BatchFlowManager, computeAdaptiveUploadConcurrency, type BatchTask };

export type BibliographyTextFormat = 'bibtex' | 'ris' | 'csl_json' | 'endnote_xml' | 'mods' | 'zotero_rdf' | 'medline' | 'csv';

const TEXT_BIBLIOGRAPHY_EXTENSIONS: ReadonlyArray<string> = [
  '.bib', '.bibtex', '.ris', '.csl.json', '.json', '.csl', '.mods', '.rdf', '.xml', '.nbib', '.medline', '.txt', '.csv',
];

export function detectBibliographyFileFormat(
  file: Pick<File, 'name'>,
  textSample?: string,
): BibliographyTextFormat | null {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.bib') || lowerName.endsWith('.bibtex')) return 'bibtex';
  if (lowerName.endsWith('.ris')) return 'ris';
  if (lowerName.endsWith('.csl.json') || lowerName.endsWith('.json') || lowerName.endsWith('.csl')) return 'csl_json';
  if (lowerName.endsWith('.mods')) return 'mods';
  if (lowerName.endsWith('.rdf')) return 'zotero_rdf';
  if (lowerName.endsWith('.nbib') || lowerName.endsWith('.medline')) return 'medline';
  if (lowerName.endsWith('.csv')) return 'csv';
  if (lowerName.endsWith('.xml')) {
    if (textSample) {
      if (/<(?:mods:)?mods(?:Collection)?[\s>]/i.test(textSample)) return 'mods';
      if (/<rdf:RDF[\s>]/i.test(textSample)) return 'zotero_rdf';
    }
    return 'endnote_xml';
  }
  if (lowerName.endsWith('.txt')) {
    if (!textSample) return 'bibtex';
    const trimmed = textSample.trimStart();
    if (/^TY\s+-/m.test(trimmed)) return 'ris';
    if (/^PMID-\s*\d+/m.test(trimmed)) return 'medline';
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) return 'csl_json';
    return 'bibtex';
  }

  return null;
}

export interface FileIngestionStrategyContext {
  readonly spaceId: string;
  readonly index: number;
  readonly provisionalId: string;
  readonly effectiveCollection?: string;
  readonly store: ProcessModalStoreApi;
  readonly uploadedCache: Map<File, UploadedMultipartFile>;
  readonly signal?: AbortSignal;
  readonly registerBackgroundExtraction?: (promise: Promise<void>) => void;
  readonly markFileSucceeded: (
    file: File,
    index: number,
    provisionalId: string,
    extractedTitle: string,
    finalItemId?: string,
    updateProvisional?: boolean,
  ) => void;
  readonly markFileFailed?: (
    file: File,
    index: number,
    provisionalId: string,
    errorMsg: string,
  ) => void;
}

export interface FileIngestionStrategy {
  readonly id: string;
  canHandle(file: File): boolean;
  execute(file: File, ctx: FileIngestionStrategyContext): Promise<void>;
}

async function ingestTextContent(
  file: File,
  source: BibliographyTextFormat,
  content: string,
  ctx: FileIngestionStrategyContext,
): Promise<{ extractedTitle: string; resolvedItemId?: string; runId?: string }> {
  const res = await executeLibraryIngestion(ctx.spaceId, {
    source,
    content,
    collectionId: ctx.effectiveCollection,
  });

  const resRec = asRecord(res);
  const dataRec = asRecord(resRec?.data);
  const itemRec = asRecord(dataRec?.item) ?? asRecord(resRec?.item);
  const bibRunId = getStringField(dataRec, 'runId') || getStringField(resRec, 'runId');
  let extractedTitle = getStringField(itemRec, 'title') || file.name;
  let resolvedItemId =
    getStringField(itemRec, 'id') ||
    getStringField(dataRec, 'itemId') ||
    getStringField(resRec, 'itemId');

  if (bibRunId) {
    const pollOutcome = await pollIngestionRunCompletion(ctx.spaceId, bibRunId, {
      fallbackTitle: extractedTitle,
      initialItemId: resolvedItemId,
      signal: ctx.signal,
    });
    if (!pollOutcome.ok) {
      throw new Error(pollOutcome.error || 'Bibliography import failed');
    }
    extractedTitle = pollOutcome.title || extractedTitle;
    resolvedItemId = pollOutcome.itemId || resolvedItemId;
  }

  return { extractedTitle, resolvedItemId, runId: bibRunId };
}

export const TextBibliographyFileStrategy: FileIngestionStrategy = {
  id: 'text-bibliography',
  canHandle(file: File): boolean {
    const lowerName = file.name.toLowerCase();
    return TEXT_BIBLIOGRAPHY_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  },
  async execute(file: File, ctx: FileIngestionStrategyContext): Promise<void> {
    ctx.store.patchBatchItemAndRecalculate(
      ctx.provisionalId,
      { status: 'PROCESSING' },
      { processingPatch: { status: 'PROCESSING' } },
    );

    const content = await file.text();
    const source = detectBibliographyFileFormat(file, content) || 'bibtex';
    const { extractedTitle, resolvedItemId } = await ingestTextContent(file, source, content, ctx);
    ctx.markFileSucceeded(file, ctx.index, ctx.provisionalId, extractedTitle, resolvedItemId, true);
  },
};

interface QueuedIngestionFileEntry {
  file: File;
  index: number;
  provisionalId: string;
}

interface BundledTextFileBatch {
  source: BibliographyTextFormat;
  entries: QueuedIngestionFileEntry[];
  mergedContent: string;
  totalBytes: number;
}

const TEXT_BUNDLE_MAX_BYTES = 384 * 1024; // 384 KB byte budget per HTTP request
const TEXT_BUNDLE_MAX_FILES = 150; // Cap files per bundle
const BUNDLED_TEXT_FORMATS = new Set<string>(['csv', 'bibtex', 'ris', 'medline', 'csl_json']);

function splitCsvHeaderAndBody(csvInput: string): { header: string; body: string } | null {
  const cleaned = csvInput.replace(/^\uFEFF/, '').replace(/^(?:[ \t]*\r?\n)+/, '');
  let inQuotes = false;
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '"') {
      if (inQuotes && cleaned[i + 1] === '"') i += 1;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
      const header = cleaned.slice(0, i).trim();
      const bodyStart = ch === '\r' && cleaned[i + 1] === '\n' ? i + 2 : i + 1;
      const body = cleaned.slice(bodyStart).replace(/[\r\n]+$/, '');
      return header && body.trim() ? { header, body } : null;
    }
  }
  return null;
}

/**
 * Coalesces lightweight text bibliography files (.csv, .bib, .ris, .medline, .txt)
 * by KB byte budget (384 KB) and file count (150 files) so 1,000 tiny CSV/BibTeX files
 * are sent in 7-10 bulk HTTP requests instead of 1,000 individual HTTP requests.
 */
export async function bundleLightweightTextFiles(
  entries: ReadonlyArray<QueuedIngestionFileEntry>,
): Promise<{
  bundles: BundledTextFileBatch[];
  passthroughEntries: QueuedIngestionFileEntry[];
}> {
  const bundles: BundledTextFileBatch[] = [];
  const passthroughEntries: QueuedIngestionFileEntry[] = [];
  const activeBuckets = new Map<
    string,
    {
      source: BibliographyTextFormat;
      csvHeader?: string;
      entries: QueuedIngestionFileEntry[];
      chunks: string[];
      totalBytes: number;
    }
  >();

  const flushBucket = (key: string) => {
    const bucket = activeBuckets.get(key);
    if (!bucket || bucket.entries.length === 0) return;
    activeBuckets.delete(key);
    if (bucket.entries.length === 1) {
      passthroughEntries.push(bucket.entries[0]);
      return;
    }
    const mergedContent =
      bucket.source === 'csl_json'
        ? `[${bucket.chunks.join(',')}]`
        : bucket.source === 'csv' && bucket.csvHeader
          ? `${bucket.csvHeader}\n${bucket.chunks.join('\n')}`
          : bucket.chunks.join('\n\n');
    bundles.push({
      source: bucket.source,
      entries: bucket.entries,
      mergedContent,
      totalBytes: bucket.totalBytes,
    });
  };

  for (const entry of entries) {
    const { file } = entry;
    // Only bundle lightweight text files (<= 128 KB each)
    if (
      !TextBibliographyFileStrategy.canHandle(file) ||
      file.size > 128 * 1024 ||
      file.size === 0
    ) {
      passthroughEntries.push(entry);
      continue;
    }

    let rawText = '';
    try {
      rawText = (await file.text()).trim();
    } catch {
      passthroughEntries.push(entry);
      continue;
    }
    if (!rawText) {
      passthroughEntries.push(entry);
      continue;
    }

    const format = detectBibliographyFileFormat(file, rawText);
    if (!format || !BUNDLED_TEXT_FORMATS.has(format)) {
      passthroughEntries.push(entry);
      continue;
    }

    let bucketKey: string = format;
    let payloadChunk = rawText;
    let csvHeader: string | undefined;

    if (format === 'csl_json') {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(rawText);
      } catch (_err) {
        // Invalid CSL-JSON syntax; pass entry through unmerged
        passthroughEntries.push(entry);
        continue;
      }
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const validObjs = arr.filter(isRecord);
      if (validObjs.length === 0) {
        passthroughEntries.push(entry);
        continue;
      }
      payloadChunk = validObjs.map((o) => JSON.stringify(o)).join(',');
    } else if (format === 'csv') {
      const csvParts = splitCsvHeaderAndBody(rawText);
      if (!csvParts) {
        passthroughEntries.push(entry);
        continue;
      }
      csvHeader = csvParts.header;
      payloadChunk = csvParts.body;
      bucketKey = `csv:${csvHeader.toLowerCase()}`;
    }

    const byteLen = payloadChunk.length;
    const existing = activeBuckets.get(bucketKey);
    if (
      existing &&
      (existing.totalBytes + byteLen > TEXT_BUNDLE_MAX_BYTES ||
        existing.entries.length >= TEXT_BUNDLE_MAX_FILES)
    ) {
      flushBucket(bucketKey);
    }

    let target = activeBuckets.get(bucketKey);
    if (!target) {
      target = {
        source: format,
        csvHeader,
        entries: [],
        chunks: [],
        totalBytes: csvHeader ? csvHeader.length + 1 : 0,
      };
      activeBuckets.set(bucketKey, target);
    }

    target.entries.push(entry);
    target.chunks.push(payloadChunk);
    target.totalBytes += byteLen + 2;
  }

  for (const key of Array.from(activeBuckets.keys())) {
    flushBucket(key);
  }

  return { bundles, passthroughEntries };
}

const MAX_CONCURRENT_BACKGROUND_POLLS = 4;
let activeBackgroundPolls = 0;
const backgroundPollWaiters: Array<() => void> = [];

async function withBoundedBackgroundPoll<T>(fn: () => Promise<T>): Promise<T> {
  if (activeBackgroundPolls >= MAX_CONCURRENT_BACKGROUND_POLLS) {
    await new Promise<void>((resolve) => backgroundPollWaiters.push(resolve));
  }
  activeBackgroundPolls++;
  try {
    return await fn();
  } finally {
    activeBackgroundPolls--;
    const next = backgroundPollWaiters.shift();
    if (next) next();
  }
}

const EDGE_UPLOAD_HASH_TTL_MS = 60_000;
const MAX_EDGE_UPLOAD_HASH_ENTRIES = 128;
const edgeUploadHashInFlight = new Map<
  string,
  { expiresAt: number; promise: Promise<UploadedMultipartFile> }
>();

function pruneEdgeUploadHashCache(now: number): void {
  for (const [key, entry] of edgeUploadHashInFlight) {
    if (entry.expiresAt <= now) {
      edgeUploadHashInFlight.delete(key);
    }
  }
  while (edgeUploadHashInFlight.size >= MAX_EDGE_UPLOAD_HASH_ENTRIES) {
    const oldestKey = edgeUploadHashInFlight.keys().next().value;
    if (oldestKey === undefined) break;
    edgeUploadHashInFlight.delete(oldestKey);
  }
}

export const BinaryAttachmentFileStrategy: FileIngestionStrategy = {
  id: 'binary-attachment',
  canHandle(_file: File): boolean {
    return true;
  },
  async execute(file: File, ctx: FileIngestionStrategyContext): Promise<void> {
    // 1. Surgical 128KB PDF Sniffing + Direct Browser-IP Resolution IN PARALLEL with network upload
    const edgeResolutionPromise = sniffPdfEdgeIdentifier(file)
      .then((sniffed) => {
        if (!sniffed) return null;
        if (sniffed.type === 'doi') return lookupAcademicIdentifierDirect({ source: 'doi', doi: sniffed.value });
        if (sniffed.type === 'arxiv') return lookupAcademicIdentifierDirect({ source: 'arxiv', arxivId: sniffed.value });
        if (sniffed.type === 'pmid') return lookupAcademicIdentifierDirect({ source: 'pmid', pmid: sniffed.value });
        return lookupAcademicIdentifierDirect({ source: 'url', url: sniffed.value });
      })
      .catch(() => null);

    // 2. WebCrypto SHA-256 Pre-Flight Upload Deduplication (TTL-bounded to 60s to prevent stale fileId)
    let uploadRes = ctx.uploadedCache.get(file);
    if (!uploadRes) {
      const contentHash = await computeEdgeFileSha256(file);
      const hashCacheKey = contentHash ? `${ctx.spaceId}:${contentHash}` : null;
      const now = Date.now();
      const cachedEntry = hashCacheKey ? edgeUploadHashInFlight.get(hashCacheKey) : undefined;

      if (cachedEntry && cachedEntry.expiresAt > now) {
        uploadRes = await cachedEntry.promise;
      } else {
        if (hashCacheKey && cachedEntry) edgeUploadHashInFlight.delete(hashCacheKey);
        const uploadTask = uploadLibraryFileMultipart(ctx.spaceId, file, {
          contentHash: contentHash || undefined,
          onProgress: (percent: number) => {
            ctx.store.updateProcessingItem(ctx.provisionalId, { progress: percent });
          },
          signal: ctx.signal,
        });
        if (hashCacheKey) {
          pruneEdgeUploadHashCache(now);
          edgeUploadHashInFlight.set(hashCacheKey, {
            expiresAt: now + EDGE_UPLOAD_HASH_TTL_MS,
            promise: uploadTask,
          });
        }
        try {
          uploadRes = await uploadTask;
        } catch (err) {
          if (hashCacheKey) edgeUploadHashInFlight.delete(hashCacheKey);
          throw err;
        }
      }
      if (uploadRes?.fileId) {
        ctx.uploadedCache.set(file, uploadRes);
      }
    }

    if (!uploadRes?.fileId) {
      throw new Error('Upload succeeded without file identifier');
    }

    const edgeOverrides = await edgeResolutionPromise;
    const edgeTitle =
      typeof edgeOverrides?.title === 'string' && edgeOverrides.title.trim()
        ? edgeOverrides.title.trim()
        : undefined;
    const identifiedTitle = edgeTitle || cleanFilenameToTitle(file.name);

    ctx.store.patchBatchItemAndRecalculate(
      ctx.provisionalId,
      { status: 'PROCESSING', ...(edgeTitle ? { itemName: edgeTitle } : {}) },
      {
        ...(edgeTitle ? { currentTitle: edgeTitle } : {}),
        processingPatch: {
          status: 'PROCESSING',
          fileId: uploadRes.fileId,
          fileUrl: uploadRes.url,
          ...(edgeTitle ? { extractedTitle: edgeTitle } : {}),
          progress: 100,
        },
      },
    );

    let ingestRes: Awaited<ReturnType<typeof executeLibraryIngestion>>;
    try {
      ingestRes = await executeLibraryIngestion(
        ctx.spaceId,
        {
          source: 'pdf',
          fileId: uploadRes.fileId,
          filename: file.name,
          collectionId: ctx.effectiveCollection,
          ...(edgeOverrides
            ? { overrides: { ...edgeOverrides, _clientResolved: true } }
            : {}),
        },
        { signal: ctx.signal },
      );
    } catch (err: unknown) {
      await deleteUnattachedLibraryFile(ctx.spaceId, uploadRes.fileId).catch(() => undefined);
      throw err;
    }

    const ingestRec = asRecord(ingestRes);
    const ingestData = asRecord(ingestRec?.data);
    const runId = getStringField(ingestData, 'runId') || getStringField(ingestRec, 'runId');
    const completedItemId =
      getStringField(ingestData, 'itemId') || getStringField(ingestRec, 'itemId');

    if (runId) {
      ctx.store.patchBatchItemAndRecalculate(
        ctx.provisionalId,
        { status: 'PROCESSING', itemName: identifiedTitle, itemId: completedItemId },
        {
          currentTitle: identifiedTitle,
          processingPatch: {
            status: 'PROCESSING',
            extractedTitle: identifiedTitle,
            ...(completedItemId ? { itemId: completedItemId } : {}),
            progress: 95,
          },
        },
      );

      const extractionPromise = withBoundedBackgroundPoll(() =>
        pollIngestionRunCompletion(ctx.spaceId, runId, {
          fallbackTitle: identifiedTitle,
          initialItemId: completedItemId,
          signal: ctx.signal,
        }),
      )
        .then((pollOutcome) => {
          if (pollOutcome.ok) {
            ctx.markFileSucceeded(file, ctx.index, ctx.provisionalId, pollOutcome.title || identifiedTitle, pollOutcome.itemId || completedItemId, true);
          } else {
            ctx.markFileFailed?.(file, ctx.index, ctx.provisionalId, pollOutcome.error || 'Extraction failed');
          }
        })
        .catch((err: unknown) => {
          ctx.markFileFailed?.(file, ctx.index, ctx.provisionalId, err instanceof Error ? err.message : String(err));
        });

      if (ctx.registerBackgroundExtraction) ctx.registerBackgroundExtraction(extractionPromise);
      else await extractionPromise;
      return;
    }

    if (!completedItemId) {
      await deleteUnattachedLibraryFile(ctx.spaceId, uploadRes.fileId).catch(() => undefined);
      throw new Error('Ingestion completed without a Library item identifier');
    }

    ctx.markFileSucceeded(file, ctx.index, ctx.provisionalId, identifiedTitle, completedItemId, true);
  },
};

const FILE_INGESTION_STRATEGY_REGISTRY: ReadonlyArray<FileIngestionStrategy> = [
  TextBibliographyFileStrategy,
  BinaryAttachmentFileStrategy,
];

export function resolveFileIngestionStrategy(file: File): FileIngestionStrategy {
  return (
    FILE_INGESTION_STRATEGY_REGISTRY.find((strategy) => strategy.canHandle(file)) ||
    BinaryAttachmentFileStrategy
  );
}

export async function executeBundledTextBatch(
  bundle: BundledTextFileBatch,
  ctx: {
    spaceId: string;
    effectiveCollection?: string;
    store: ProcessModalStoreApi;
    signal?: AbortSignal;
    markFileSucceeded: FileIngestionStrategyContext['markFileSucceeded'];
    markFileFailed: NonNullable<FileIngestionStrategyContext['markFileFailed']>;
  },
): Promise<void> {
  if (ctx.signal?.aborted) throw new Error('Processing cancelled');
  const firstEntry = bundle.entries[0];
  for (const entry of bundle.entries) {
    ctx.store.patchBatchItemAndRecalculate(
      entry.provisionalId,
      { status: 'PROCESSING', error: undefined },
      { processingPatch: { status: 'PROCESSING' } },
    );
  }
  try {
    const { extractedTitle, resolvedItemId, runId } = await ingestTextContent(
      firstEntry.file,
      bundle.source,
      bundle.mergedContent,
      {
        spaceId: ctx.spaceId,
        index: firstEntry.index,
        provisionalId: firstEntry.provisionalId,
        effectiveCollection: ctx.effectiveCollection,
        store: ctx.store,
        uploadedCache: new Map(),
        signal: ctx.signal,
        markFileSucceeded: ctx.markFileSucceeded,
        markFileFailed: ctx.markFileFailed,
      },
    );
    const pr = runId ? await fetchIngestionRunProgress(ctx.spaceId, runId).catch(() => null) : null;
    const progressItems = Array.isArray(pr?.items) ? pr.items : [];
    const runStatus = (pr?.status || '').toUpperCase();
    const firstFailed = progressItems.find((it) => (it.status || '').toUpperCase() === 'FAILED');
    const failedCount =
      typeof pr?.failed === 'number'
        ? pr.failed
        : progressItems.filter((it) => (it.status || '').toUpperCase() === 'FAILED').length;
    if (failedCount > 0 || runStatus === 'FAILED' || runStatus === 'FAILED_FINAL') {
      const failMsg = firstFailed?.error || `${failedCount || bundle.entries.length} record(s) failed during bundled import`;
      for (const entry of bundle.entries) ctx.markFileFailed(entry.file, entry.index, entry.provisionalId, failMsg);
      return;
    }
    for (const [entryIndex, entry] of bundle.entries.entries()) {
      const outcome = progressItems[entryIndex];
      ctx.markFileSucceeded(
        entry.file,
        entry.index,
        entry.provisionalId,
        outcome?.title || outcome?.itemName || (entryIndex === 0 ? extractedTitle : entry.file.name),
        outcome?.itemId || (bundle.entries.length === 1 ? resolvedItemId : undefined),
        true,
      );
    }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Bundled import failed';
    for (const entry of bundle.entries) {
      ctx.markFileFailed(entry.file, entry.index, entry.provisionalId, errorMsg);
    }
  }
}
