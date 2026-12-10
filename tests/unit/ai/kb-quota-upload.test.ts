import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  sourceEntryToAttachedPayload,
  type SourceEntry,
} from '@/features/ai/context/source.port';
import {
  fetchKnowledgeQuota,
  promoteDocumentToKb,
  removeDocumentFromKb,
} from '@/features/ai/transport/docs';

describe('Knowledge Base & Storage Quota Source Transport', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serializes ephemeral storage-backed uploads vs promoted KB uploads cleanly', () => {
    const ephemeralUpload: SourceEntry = {
      id: 'node-1',
      fileId: 'blob-1',
      name: 'notes.pdf',
      enabled: true,
      sourceType: 'upload',
      indexed: false,
      ephemeral: true,
    };
    expect(sourceEntryToAttachedPayload(ephemeralUpload)).toEqual({
      kind: 'upload',
      title: 'notes.pdf',
      source_id: 'blob-1',
      source_type: 'file',
      file_id: 'blob-1',
      has_pdf: true,
      indexed: false,
      ephemeral: true,
    });

    const promotedUpload: SourceEntry = {
      id: 'node-2',
      fileId: 'blob-2',
      name: 'kb-paper.pdf',
      enabled: true,
      sourceType: 'upload',
      indexed: true,
      ephemeral: false,
    };
    expect(sourceEntryToAttachedPayload(promotedUpload)).toEqual({
      kind: 'upload',
      title: 'kb-paper.pdf',
      source_id: 'blob-2',
      source_type: 'file',
      file_id: 'blob-2',
      has_pdf: true,
      indexed: true,
    });
  });

  it('calls quota, promote, and demote endpoints with normalized spaceId', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: {
              spaceId: 'sp-1',
              storageUsedBytes: 1024,
              storageMaxBytes: 524288000,
              kbDocsUsed: 1,
              kbDocsMax: 128,
              kbChunksUsed: 32,
              kbChunksMax: 4096,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const quota = await fetchKnowledgeQuota('sp-1');
    expect(quota.kbChunksMax).toBe(4096);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain(
      '/api/v1/ai/documents/quota?spaceId=sp-1',
    );

    await promoteDocumentToKb('node-1', 'sp-1');
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain(
      '/api/v1/ai/documents/node-1/index?spaceId=sp-1',
    );
    expect(fetchSpy.mock.calls[1]?.[1]?.method).toBe('POST');

    await removeDocumentFromKb('node-1', 'sp-1');
    expect(String(fetchSpy.mock.calls[2]?.[0])).toContain(
      '/api/v1/ai/documents/node-1/index?spaceId=sp-1',
    );
    expect(fetchSpy.mock.calls[2]?.[1]?.method).toBe('DELETE');
  });
});
