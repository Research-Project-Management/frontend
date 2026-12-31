import { describe, it, expect } from "vitest";
import { fromAny, fromPartial } from "@total-typescript/shoehorn";
import type { Collection, CollectionHierarchyNode, Item } from "@/features/library/types/core.types";
import { normalizeAuthors, parseAuthorName } from "@/features/library/domain/creators";
import { getCleanStyleLabel, formatCitationStyleLabel } from "@/features/library/domain/citations";
import { getLibraryPermissions, getScopeTarget } from "@/features/library/domain/permissions.policy";
import { getItemFileUrl, isProjectSpace } from "@/features/library/domain/identifiers";

describe("Library Domain Layer — Tree, Sorting, Permissions & Metadata Contracts", () => {
  describe("Tree Structure & Cycle Guard (tree-helpers.ts)", () => {
    it("should build a nested tree from a flat collection array", async () => {
      const { buildCollectionTree } =
        await import("@/features/library/domain/collection-tree");
      const collections: Parameters<typeof buildCollectionTree>[0] = fromPartial([
        { id: "c1", name: "Root 1", parentId: null },
        { id: "c2", name: "Child 1.1", parentId: "c1" },
        { id: "c3", name: "Child 1.1.1", parentId: "c2" },
        { id: "c4", name: "Root 2", parentId: null },
      ]);

      const tree = buildCollectionTree(collections);
      expect(tree.length).toBe(2);
      expect(tree[0].id).toBe("c1");
      expect(tree[0].children.length).toBe(1);
      expect(tree[0].children[0].id).toBe("c2");
      expect(tree[0].children[0].children[0].id).toBe("c3");
      expect(tree[1].id).toBe("c4");
    });

    it("should break circular parent cycles gracefully without stack overflow", async () => {
      const { buildCollectionTree } =
        await import("@/features/library/domain/collection-tree");
      // Create a circular dependency: A -> B -> A and self-reference: C -> C
      const collections: Collection[] = fromPartial([
        { id: "cA", name: "Cyclic A", parentId: "cB" },
        { id: "cB", name: "Cyclic B", parentId: "cA" },
        { id: "cC", name: "Self Cyclic C", parentId: "cC" },
      ]);

      const tree = buildCollectionTree(collections);
      // All cyclic nodes must be safely converted to root nodes to prevent infinite recursion
      expect(tree.length).toBeGreaterThanOrEqual(2);
      // Ensure children do not reference their ancestor
      const findCycle = (
        node: CollectionHierarchyNode,
        seen = new Set<string>(),
      ): boolean => {
        if (seen.has(node.id)) return true;
        seen.add(node.id);
        return node.children.some((child) =>
          findCycle(child, new Set(seen)),
        );
      };
      expect(tree.some((root) => findCycle(root))).toBe(false);
    });

    it("should accurately compute valid move targets excluding self and all descendants", async () => {
      const { getValidMoveTargets } =
        await import("@/features/library/domain/collection-tree");
      const collections: Collection[] = fromPartial([
        { id: "root", name: "Root", parentId: null },
        { id: "child", name: "Child", parentId: "root" },
        { id: "grandchild", name: "Grandchild", parentId: "child" },
        { id: "other", name: "Other Root", parentId: null },
      ]);

      const validForChild = getValidMoveTargets(collections, "child");
      const validIds = validForChild.map((c) => c.id);
      expect(validIds).toContain("root");
      expect(validIds).toContain("other");
      expect(validIds).not.toContain("child");
      expect(validIds).not.toContain("grandchild");
    });

    it("should exclude the current parent from reparent targets to avoid a no-op move", async () => {
      const { getValidReparentTargets } =
        await import("@/features/library/domain/collection-tree");
      const collections: Collection[] = fromPartial([
        { id: "root", name: "Root", parentId: null },
        { id: "child", name: "Child", parentId: "root" },
        { id: "other", name: "Other Root", parentId: null },
      ]);

      const validIds = getValidReparentTargets(collections, "child").map((c) => c.id);
      expect(validIds).toContain("other");
      expect(validIds).not.toContain("root");
      expect(validIds).not.toContain("child");
    });

    it("should filter collections preserving ancestor chain", async () => {
      const { filterCollections } =
        await import("@/features/library/domain/collection-tree");
      const collections: Collection[] = fromPartial([
        { id: "root", name: "Physics Department", parentId: null },
        { id: "child", name: "Quantum Optics Lab", parentId: "root" },
        { id: "unrelated", name: "Computer Science", parentId: null },
      ]);

      const filtered = filterCollections(collections, "Quantum");
      const ids = filtered.map((c) => c.id);
      expect(ids).toContain("child");
      expect(ids).toContain("root"); // Parent preserved!
      expect(ids).not.toContain("unrelated");
    });
  });

  describe("Library Sorting Utility (sort-items.ts)", () => {
    it("should pin processing items to the top regardless of sort direction", async () => {
      const { sortLibraryItems } =
        await import("@/features/library/domain/item-sort");
      const items: Item[] = fromPartial([
        { id: "1", title: "Beta", year: 2020 },
        { id: "2", title: "Alpha", year: 2024, _isProcessing: true },
        { id: "3", title: "Gamma", year: 2022 },
      ]);
      const res = sortLibraryItems(items, "title", "asc", false);
      expect(res[0].id).toBe("2");
      expect(res[1].id).toBe("1");
      expect(res[2].id).toBe("3");
    });

    it("should sort regular items alphabetically and numerically", async () => {
      const { sortLibraryItems } =
        await import("@/features/library/domain/item-sort");
      const items: Item[] = fromPartial([
        { id: "1", title: "Charlie", year: 2020 },
        { id: "2", title: "Alpha", year: 2024 },
        { id: "3", title: "Bravo", year: 2022 },
      ]);
      const asc = sortLibraryItems(items, "title", "asc", false);
      expect(asc.map((i) => i.title)).toEqual(["Alpha", "Bravo", "Charlie"]);

      const descYear = sortLibraryItems(items, "year", "desc", false);
      expect(descYear.map((i) => i.year)).toEqual([2024, 2022, 2020]);
    });

    it("should correctly handle author and date aliases", async () => {
      const { sortLibraryItems } =
        await import("@/features/library/domain/item-sort");
      const items: Item[] = fromPartial([
        { id: "1", authors: ["Knuth"], createdAt: "2024-01-01" },
        { id: "2", authors: ["Einstein"], createdAt: "2024-05-01" },
      ]);
      const sortedByAuthor = sortLibraryItems(items, "authors", "asc", false);
      expect(sortedByAuthor[0].id).toBe("2");

      const sortedByDate = sortLibraryItems(items, "dateAdded", "desc", false);
      expect(sortedByDate[0].id).toBe("2");
    });

    it("should correctly handle publication and dateDeleted aliases", async () => {
      const { sortLibraryItems } =
        await import("@/features/library/domain/item-sort");
      const items: Item[] = fromPartial([
        {
          id: "1",
          title: "Paper 1",
          publicationTitle: "Nature",
          deletedAt: "2026-03-01",
        },
        {
          id: "2",
          title: "Paper 2",
          publicationTitle: "ACM Computing",
          deletedAt: "2026-05-01",
        },
      ]);

      const sortedByPub = sortLibraryItems(items, "publication", "asc", false);
      expect(sortedByPub[0].id).toBe("2"); // 'ACM Computing' < 'Nature'

      const sortedByDeleted = sortLibraryItems(
        items,
        "dateDeleted",
        "desc",
        false,
      );
      expect(sortedByDeleted[0].id).toBe("2"); // May > March

      const sortedByDeletedAt = sortLibraryItems(
        items,
        "deletedAt",
        "asc",
        false,
      );
      expect(sortedByDeletedAt[0].id).toBe("1"); // March < May
    });
  });

  describe("Scope & Permissions Domain (library-permissions.policy.ts)", () => {
    it("should grant full unrestricted ownership capabilities for User Library scope", () => {
      const userScope = {
        type: "personal" as const,
        spaceId: "user-1",
        name: "My Library",
      };
      const perms = getLibraryPermissions(userScope);

      expect(perms.canRead).toBe(true);
      expect(perms.canCreateItem).toBe(true);
      expect(perms.canEditItem).toBe(true);
      expect(perms.canDeleteItem).toBe(true);
      expect(perms.canPurgeItem).toBe(true);
      expect(perms.canManageCollections).toBe(true);
      expect(perms.canImport).toBe(true);
      expect(perms.canExport).toBe(true);
      expect(perms.canAnnotate).toBe(true);

      const target = getScopeTarget(userScope);
      expect(target.isProject).toBe(false);
      expect(target.projectId).toBeUndefined();
      expect(target.itemsApiUrl).toBe("/api/v1/spaces/user-1/library/items");
    });

    it("should grant full management permissions for Project Owner and Coordinator", () => {
      const ownerScope = {
        type: "project" as const,
        id: "proj-123",
        projectId: "proj-123",
        name: "AI Research",
        role: "owner" as const,
      };
      const ownerPerms = getLibraryPermissions(ownerScope);
      expect(ownerPerms.canCreateItem).toBe(true);
      expect(ownerPerms.canEditItem).toBe(true);
      expect(ownerPerms.canDeleteItem).toBe(true);
      expect(ownerPerms.canManageCollections).toBe(true);
      expect(ownerPerms.canImport).toBe(true);
      expect(ownerPerms.canExport).toBe(true);

      const coordinatorScope = {
        type: "project" as const,
        id: "proj-123",
        projectId: "proj-123",
        name: "AI Research",
        role: "coordinator" as const,
      };
      const coordPerms = getLibraryPermissions(coordinatorScope);
      expect(coordPerms.canCreateItem).toBe(true);
      expect(coordPerms.canEditItem).toBe(true);
      expect(coordPerms.canDeleteItem).toBe(true);
      expect(coordPerms.canManageCollections).toBe(true);
      expect(coordPerms.canImport).toBe(true);
    });

    it("should allow Contributor to create/edit/manage collections but disallow permanent deletion", () => {
      const contributorScope = {
        type: "project" as const,
        id: "proj-456",
        projectId: "proj-456",
        name: "Quantum Lab",
        role: "contributor" as const,
      };
      const perms = getLibraryPermissions(contributorScope);
      expect(perms.canRead).toBe(true);
      expect(perms.canCreateItem).toBe(true);
      expect(perms.canEditItem).toBe(true);
      expect(perms.canDeleteItem).toBe(false); // Only management can permanently delete
      expect(perms.canManageCollections).toBe(true);
      expect(perms.canImport).toBe(true);
      expect(perms.canExport).toBe(true);
      expect(perms.canAnnotate).toBe(true);

      // Verify Backend effectivePermissions tokens (library:upload, library:update, library:annotate)
      const tokenPerms = getLibraryPermissions(contributorScope, {
        role: "contributor",
        effectivePermissions: [
          "library:read",
          "library:upload",
          "library:update",
          "library:export",
          "library:annotate",
        ],
      });
      expect(tokenPerms.canCreateItem).toBe(true);
      expect(tokenPerms.canImport).toBe(true);
      expect(tokenPerms.canEditItem).toBe(true);
      expect(tokenPerms.canManageCollections).toBe(true);
    });

    it("should enforce strict read-only/annotation restrictions for Reviewer role", () => {
      const reviewerScope = {
        type: "project" as const,
        id: "proj-789",
        projectId: "proj-789",
        name: "Review Panel",
        role: "reviewer" as const,
      };
      const perms = getLibraryPermissions(reviewerScope);
      expect(perms.canRead).toBe(true);
      expect(perms.canExport).toBe(true);
      expect(perms.canAnnotate).toBe(true);
      expect(perms.canCreateItem).toBe(false);
      expect(perms.canEditItem).toBe(false);
      expect(perms.canDeleteItem).toBe(false);
      expect(perms.canManageCollections).toBe(false);
      expect(perms.canImport).toBe(false);

      const target = getScopeTarget(reviewerScope);
      expect(target.isProject).toBe(true);
      expect(target.spaceId).toBe("proj-789");
      expect(target.itemsApiUrl).toBe(
        "/api/v1/spaces/proj-789/library/items",
      );
    });

    it("should fall back non-canonical legacy roles (admin, editor, member) to read-only reviewer permissions", () => {
      for (const nonCanonicalRole of [
        "admin",
        "editor",
        "member",
        "viewer",
        undefined,
      ]) {
        const perms = getLibraryPermissions({
          type: "project",
          id: "proj-legacy",
          projectId: "proj-legacy",
          name: "Legacy Test",
          role: fromAny(nonCanonicalRole),
        });
        expect(perms.canRead).toBe(true);
        expect(perms.canExport).toBe(true);
        expect(perms.canCreateItem).toBe(false);
        expect(perms.canEditItem).toBe(false);
        expect(perms.canDeleteItem).toBe(false);
        expect(perms.canManageCollections).toBe(false);
        expect(perms.canImport).toBe(false);
      }
    });
  });

  describe("Declarative Schema & Export Mappings (item-types.types.ts, citations.ts, diff.ts)", () => {
    it("should derive REVERSE_BASE_FIELD_MAPPINGS automatically from BASE_FIELD_MAPPINGS", async () => {
      const {
        BASE_FIELD_MAPPINGS,
        REVERSE_BASE_FIELD_MAPPINGS,
        deriveReverseBaseFieldMappings,
        getPrimaryCreatorType,
        getVenueFieldForType,
        getPublisherFieldForType,
        buildStaticFieldsForType,
      } = await import("@/features/library/domain/metadata/item-type-registry");

      const recomputed = deriveReverseBaseFieldMappings(BASE_FIELD_MAPPINGS);
      expect(REVERSE_BASE_FIELD_MAPPINGS).toEqual(recomputed);
      expect(REVERSE_BASE_FIELD_MAPPINGS.bookSection?.bookTitle).toBe(
        "publicationTitle",
      );
      expect(REVERSE_BASE_FIELD_MAPPINGS.thesis?.university).toBe("publisher");

      expect(getPrimaryCreatorType("artwork")).toBe("artist");
      expect(getPrimaryCreatorType("computerProgram")).toBe("programmer");
      expect(getPrimaryCreatorType("journalArticle")).toBe("author");

      expect(getVenueFieldForType("conferencePaper")).toBe("proceedingsTitle");
      expect(getVenueFieldForType("preprint")).toBe("repository");
      expect(getPublisherFieldForType("thesis")).toBe("university");
      expect(getPublisherFieldForType("patent")).toBe("issuingAuthority");
      expect(getPublisherFieldForType("computerProgram")).toBe("company");

      // Ensure buildStaticFieldsForType maps all Bibliographic Schema v42 fields declaratively
      const patentFields = buildStaticFieldsForType("patent").map(
        (f) => f.field,
      );
      expect(patentFields).toContain("patentNumber");
      expect(patentFields).toContain("issuingAuthority");
      expect(patentFields).not.toContain("issue");

      // Ensure InfoSection declarative descriptors handle citationCount, referenceCount, and DOI without hardcoded allowlists
      const { resolveInspectorFieldValue, buildInspectorFieldPatch } =
        await import("@/features/library/domain/metadata/field-schema");
      const audioItem: NonNullable<Parameters<typeof resolveInspectorFieldValue>[0]> = fromPartial({
        id: "aud-1",
        itemType: "audioRecording",
        citationCount: 42,
        referenceCount: 15,
      });
      expect(resolveInspectorFieldValue(audioItem, "citationCount")).toBe("42");
      expect(resolveInspectorFieldValue(audioItem, "referenceCount")).toBe(
        "15",
      );
      expect(
        buildInspectorFieldPatch(audioItem, "citationCount", "99"),
      ).toMatchObject({
        citationCount: 99,
        itemType: "audioRecording",
      });
    });

    it("should format clean citation style labels for UI presentation", () => {
      expect(getCleanStyleLabel("apa-7th")).toBe("APA");
      expect(getCleanStyleLabel("ieee")).toBe("IEEE");
      expect(formatCitationStyleLabel("chicago-author-date")).toBe("Chicago (Author-Date)");
    });

    it("should resolve item field values declaratively across FIELD_ALIAS_MAP in diff.ts", async () => {
      const { resolveItemFieldValue } =
        await import("@/features/library/subsystems/curation/domain/diff");

      expect(
        resolveItemFieldValue({ creators: [{ name: "Turing" }] }, "authors"),
      ).toEqual([{ name: "Turing" }]);
      expect(
        resolveItemFieldValue(
          { proceedingsTitle: "NeurIPS 2025" },
          "publicationTitle",
        ),
      ).toBe("NeurIPS 2025");
      expect(
        resolveItemFieldValue({ abstractNote: "Test summary" }, "abstract"),
      ).toBe("Test summary");
      expect(resolveItemFieldValue({ DOI: "10.1234/abc" }, "doi")).toBe(
        "10.1234/abc",
      );
      expect(
        resolveItemFieldValue({ archiveID: "2501.00001" }, "arxivId"),
      ).toBe("2501.00001");
      expect(
        resolveItemFieldValue({ date: "2025-05-01" }, "publicationDate"),
      ).toBe("2025-05-01");
    });
  });

  describe("Item URL Domain (item-url.ts)", () => {
    it("should distinguish missing scope from a canonical Space ID", () => {
      expect(isProjectSpace(undefined)).toBe(false);
      expect(isProjectSpace("0195a000-1234-7000-8000-000000000001")).toBe(true);
      expect(isProjectSpace("project-uuid-1234")).toBe(true);
    });

    it("should resolve personal file URL when the canonical personal Space is supplied", () => {
      const personalSpaceId = "0195a000-1234-7000-8000-000000000001";
      const itemWithFileId = { fileId: "file-1111" };
      expect(getItemFileUrl(itemWithFileId, personalSpaceId)).toBe(
        `/api/v1/spaces/${personalSpaceId}/library/files/file-1111/content`,
      );
    });

    it("should resolve project file URL when project scope is provided", () => {
      const itemWithFileId = { fileId: "file-1111" };
      expect(getItemFileUrl(itemWithFileId, "proj-9999")).toBe(
        "/api/v1/spaces/proj-9999/library/files/file-1111/content",
      );
    });

    it("should prioritize primary_pdf attachment over other attachments", () => {
      const item = {
        attachments: [
          {
            attachmentType: "supplementary",
            fileId: "supp-1",
            mimeType: "application/pdf",
          },
          {
            attachmentType: "primary_pdf",
            fileId: "main-pdf",
            mimeType: "application/pdf",
          },
        ],
      };
      expect(getItemFileUrl(item, "0195a000-1234-7000-8000-000000000001")).toBe(
        "/api/v1/spaces/0195a000-1234-7000-8000-000000000001/library/files/main-pdf/content",
      );
    });

    it("should fallback to arXiv direct PDF link when no file is uploaded", () => {
      const item = {
        arxivId: "2301.12345",
      };
      expect(getItemFileUrl(item)).toBe("https://arxiv.org/pdf/2301.12345.pdf");
    });
  });

  describe("Loop 2 Frontend-Backend Metadata Contract Invariants", () => {
    it("should parse compound Vietnamese surnames and preserve family-first order in normalizeAuthors", () => {
      const compound = parseAuthorName("Nguyễn Phúc Bảo An");
      expect(compound.lastName).toBe("Nguyễn Phúc");
      expect(compound.firstName).toBe("Bảo An");
      expect(compound.fullName).toBe("Nguyễn Phúc Bảo An");

      const normalized = normalizeAuthors(
        fromPartial({
          creators: [
            { firstName: "Văn An", lastName: "Nguyễn", creatorType: "author" },
          ],
        }),
      );
      expect(normalized).toEqual(["Nguyễn Văn An"]);
    });

    it("should emit only tombstone keys in patch.metadata when clearing fields and not sync authority into publisher", async () => {
      const { buildInspectorFieldPatch, buildDerivedFieldMappings } = await import(
        "@/features/library/domain/metadata/field-schema"
      );

      const { syncSetters } = buildDerivedFieldMappings();
      expect(syncSetters.authority).not.toContain("publisher");

      const patch = buildInspectorFieldPatch(
        fromPartial({
          id: "item-1",
          title: "Test Item",
          itemType: "journalArticle",
          doi: "10.1000/old",
          metadata: {
            doi: "10.1000/old",
            publicationTitle: "Unrelated Journal That Must Not Be Cloned",
          },
        }),
        "doi",
        "",
      );
      expect(patch.doi).toBe("");
      expect(patch.metadata).toEqual({ doi: null });
    });

    it("should prevent ghost tag resurrection from stale metadata.tags/keywords when itemTags/tags is empty and extract structured manual/automatic tag metadata", async () => {
      const {
        mapBackendItem,
        normalizeTags,
        extractStructuredItemTags,
      } = await import("@/features/library/domain/metadata/mapper");

      // 1. Deleting all tags (itemTags: [], tags: []) must NOT resurrect stale metadata.tags or metadata.keywords
      const mappedDeleted = mapBackendItem({
        id: "item-deleted-tags",
        title: "Paper After Deleting All Tags",
        itemType: "journalArticle",
        tags: [],
        itemTags: [],
        metadata: {
          tags: ["Resurrected-Ghost-Tag"],
          keywords: ["Resurrected-Ghost-Keyword"],
          labels: ["Resurrected-Label"],
        },
        extraFields: {
          tags: ["Resurrected-Extra-Tag"],
        },
      });
      expect(mappedDeleted.tags).toEqual([]);
      expect(mappedDeleted.keywords).toEqual([]);
      expect(normalizeTags(mappedDeleted)).toEqual([]);

      // 2. Structured tags preserve manual vs automatic provenance, colors, and shortcuts
      const mappedStructured = mapBackendItem({
        id: "item-structured-tags",
        title: "Attention Is All You Need",
        itemType: "journalArticle",
        itemTags: [
          {
            id: "it-1",
            tagId: "tag-1",
            type: "manual",
            tag: {
              id: "tag-1",
              name: "To-Read",
              type: "manual",
              color: "#ff6666",
              shortcut: 1,
            },
          },
          {
            id: "it-2",
            tagId: "tag-2",
            type: "automatic",
            tag: {
              id: "tag-2",
              name: "Self-Attention",
              type: "automatic",
            },
          },
        ],
        metadata: {
          tags: ["Stale-Old-Subject-Tag"],
        },
      });

      expect(mappedStructured.tags).toEqual(["To-Read", "Self-Attention"]);
      const structured = extractStructuredItemTags(mappedStructured);
      expect(structured).toEqual([
        {
          id: "it-1",
          tagId: "tag-1",
          name: "To-Read",
          type: "manual",
          color: "#ff6666",
          shortcut: 1,
        },
        {
          id: "it-2",
          tagId: "tag-2",
          name: "Self-Attention",
          type: "automatic",
          color: undefined,
          shortcut: null,
        },
      ]);
    });

    it("should losslessly tokenize and detokenize PDF citation deep-links into compact @cite:N tokens for NoteEditorBox", async () => {
      const {
        tokenizeCitationDeepLinksForEditor,
        detokenizeCitationDeepLinksFromEditor,
        getNotePreviewSnippet,
      } = await import("@/features/library/ui/inspector/NoteMarkdownEditor");

      const rawMarkdown = [
        "# Literature Notes: Attention Is All You Need",
        "",
        '> "Scaled Dot-Product Attention" [(Vaswani et al., 2017, p. 4)](/library/papers/550e8400-e29b-41d4-a716-446655440001?attachmentId=550e8400-e29b-41d4-a716-446655440002&page=4&annotation=550e8400-e29b-41d4-a716-446655440010)',
        "",
        '> "Multi-Head Attention allows the model to jointly attend" [(Vaswani et al., 2017, p. 5)](/library/papers/550e8400-e29b-41d4-a716-446655440001?attachmentId=550e8400-e29b-41d4-a716-446655440002&page=5&annotation=550e8400-e29b-41d4-a716-446655440011)',
      ].join("\n");

      const tokenized = tokenizeCitationDeepLinksForEditor(rawMarkdown);
      expect(tokenized.displayText).toContain(
        "[(Vaswani et al., 2017, p. 4)](@cite:1)",
      );
      expect(tokenized.displayText).toContain(
        "[(Vaswani et al., 2017, p. 5)](@cite:2)",
      );
      expect(tokenized.displayText).not.toContain("attachmentId=");
      expect(tokenized.entries).toHaveLength(2);
      expect(tokenized.entries[0]).toMatchObject({
        token: "@cite:1",
        pageNumber: 4,
        annotationId: "550e8400-e29b-41d4-a716-446655440010",
      });

      const editedDisplay = `${tokenized.displayText}\n\nMy synthesis note.`;
      const restored = detokenizeCitationDeepLinksFromEditor(
        editedDisplay,
        tokenized.tokenMap,
      );
      expect(restored).toBe(`${rawMarkdown}\n\nMy synthesis note.`);

      // Preview snippet strips raw citation URLs and keeps clean label text
      const snippet = getNotePreviewSnippet(
        rawMarkdown,
        "Literature Notes: Attention Is All You Need",
      );
      expect(snippet).toContain("(Vaswani et al., 2017, p. 4)");
      expect(snippet).not.toContain("/library/papers/");
    });
  });
});
