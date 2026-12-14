import { describe, it, expect } from 'vitest';
import { fromPartial } from '@total-typescript/shoehorn';
import type { Item, CollectionHierarchyNode } from '@/features/library/types/core.types';
import {
  doesItemMatchQueryFilter,
  hasMembershipFieldsChanged,
} from '@/features/library/domain/system-views.policy';
import { calculateFilterMatchScore } from '@/features/library/domain/metadata/extra-mapper';
import { buildExtraMetadataPatch } from '@/features/library/domain/metadata/extra';
import { applyCoupledFieldSynchronization } from '@/features/library/domain/metadata/field-descriptors';
import { cleanSingleFrontendTag } from '@/features/library/domain/metadata/sanitizers';
import {
  buildCollectionTree,
  getDescendantCollectionIds,
} from '@/features/library/domain/collection-tree';

describe('Library Audit Regressions — Pure Domain', () => {
  it('filters multi-select itemType, readStatus, tags, hasFile, hasNotes and year bounds accurately', () => {
    const item = fromPartial<Item>({
      id: 'item-1',
      title: 'Sparse Attention Mechanisms',
      type: 'preprint',
      itemType: 'preprint',
      readStatus: 'reading',
      tags: ['ML', 'NLP'],
      hasFile: true,
      noteCount: 2,
      year: 2024,
      collectionIds: ['col-1'],
    });

    expect(
      doesItemMatchQueryFilter(item, {
        itemType: 'journalArticle,preprint',
        readStatus: 'unread,reading',
        tag: 'ml,nlp',
        hasFile: true,
        hasNotes: true,
        fromYear: 2023,
        toYear: 2025,
      }),
    ).toBe(true);

    expect(doesItemMatchQueryFilter(item, { itemType: 'book,patent' })).toBe(false);
    expect(doesItemMatchQueryFilter(item, { tag: 'ml,vision' })).toBe(false);
    expect(doesItemMatchQueryFilter(item, { fromYear: 2025 })).toBe(false);
  });

  it('detects membership changes across tags, item type, and PDF attachments', () => {
    const prev = fromPartial<Item>({
      id: 'item-2',
      type: 'journalArticle',
      itemType: 'journalArticle',
      tags: ['alpha'],
      hasFile: false,
      attachments: [],
    });

    const tagChanged = fromPartial<Item>({
      ...prev,
      tags: ['alpha', 'beta'],
    });
    const pdfAdded = fromPartial<Item>({
      ...prev,
      hasFile: true,
    });
    const typeChanged = fromPartial<Item>({
      ...prev,
      type: 'conferencePaper',
    });

    expect(hasMembershipFieldsChanged(prev, tagChanged, { tags: ['alpha', 'beta'] })).toBe(true);
    expect(hasMembershipFieldsChanged(prev, pdfAdded, { hasFile: true })).toBe(true);
    expect(hasMembershipFieldsChanged(prev, typeChanged, { type: 'conferencePaper' })).toBe(true);
  });

  it('scores non-matching filter queries as 0 even when label contains alias substrings', () => {
    const miss = calculateFilterMatchScore('Journal Article', 'zzzz_nomatch', [
      'Journal',
      'Article',
      'journalArticle',
    ]);
    expect(miss).toEqual({ matches: false, score: 0 });

    const aliasHit = calculateFilterMatchScore('Conference Paper', 'proc', ['Proceedings']);
    expect(aliasHit.matches).toBe(true);
    expect(aliasHit.score).toBe(85);
  });

  it('preserves dedicated preprint arxivId when editing Extra notes', () => {
    const preprint = fromPartial<Item>({
      id: 'item-preprint',
      itemType: 'preprint',
      arxivId: '2402.17764',
      extraFields: { arxivId: '2402.17764', itemType: 'preprint' },
      extra: 'Venue: arXiv',
    });

    const patch = buildExtraMetadataPatch(preprint, 'Venue: arXiv\nCustomKey: CustomVal');
    expect(patch.arxivId).toBeUndefined();
    const extraRecord = patch.extraFields as Record<string, unknown> | undefined;
    expect(extraRecord?.arxivId).toBe('2402.17764');
  });

  it('keeps patent filingDate independent from issue/publication date synchronization', () => {
    const patent = fromPartial<Item>({
      id: 'item-patent',
      itemType: 'patent',
      date: '2024-06-01',
      filingDate: '2022-01-15',
      extraFields: { filingDate: '2022-01-15', issueDate: '2024-06-01' },
    });

    const patch: Partial<Item> & Record<string, unknown> = { filingDate: '2022-02-20' };
    applyCoupledFieldSynchronization(patent, 'filingDate', '2022-02-20', patch);
    expect(patch.date).toBeUndefined();
    expect(patch.publicationDate).toBeUndefined();
  });

  it('validates 1-character tags and 100-character tags uniformly with backend limits', () => {
    expect(cleanSingleFrontendTag('R')).toBe('R');
    expect(cleanSingleFrontendTag('C')).toBe('C');
    const maxTag = 'a'.repeat(100);
    expect(cleanSingleFrontendTag(maxTag)).toBe(maxTag);
    expect(cleanSingleFrontendTag('a'.repeat(101))).toBeNull();
    expect(cleanSingleFrontendTag('---')).toBeNull();
  });

  it('resolves descendants and breaks cycles even when flat collections carry children: []', () => {
    const flatWithEmptyChildren: CollectionHierarchyNode[] = fromPartial([
      { id: 'c1', name: 'Root', parentId: null, children: [] },
      { id: 'c2', name: 'Child', parentId: 'c1', children: [] },
      { id: 'c3', name: 'Grandchild', parentId: 'c2', children: [] },
      { id: 'cyc1', name: 'Cycle A', parentId: 'cyc2', children: [] },
      { id: 'cyc2', name: 'Cycle B', parentId: 'cyc1', children: [] },
    ]);

    expect(getDescendantCollectionIds(flatWithEmptyChildren, 'c1')).toEqual(['c1', 'c2', 'c3']);
    expect(getDescendantCollectionIds(flatWithEmptyChildren, 'cyc1')).toEqual(['cyc1', 'cyc2']);

    const tree = buildCollectionTree(flatWithEmptyChildren);
    const root = tree.find((n) => n.id === 'c1');
    expect(root?.children.map((c) => c.id)).toEqual(['c2']);
    expect(root?.children[0]?.children.map((c) => c.id)).toEqual(['c3']);
  });
});
