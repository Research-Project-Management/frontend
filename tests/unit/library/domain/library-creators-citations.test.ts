import { describe, it, expect } from "vitest";
import { fromAny } from "@total-typescript/shoehorn";
import { normalizeAuthors, parseAuthorName, formatCreatorCompact, cleanAuthorName, splitAuthorString, isNoiseAuthorName } from "@/features/library/domain/creators";
import { formatAuthors } from "@/features/library/domain/citations";
import { cleanDoi, isValidDoi, extractArxivId, getArxivPdfUrl, cleanPaperTitle, normalizeTitleCase } from "@/features/library/domain/identifiers";
import { generateCitationKey, toAsciiKeyPart } from "@/features/library/domain/citations";
import { inspectItemDifferences, aggregateItemAssets } from "@/features/library/subsystems/curation/domain/diff";

describe("Library Domain Layer — Pure Functional Logic", () => {
  describe("Creators Domain (creators.ts)", () => {
    it("should parse author names correctly with first/last names", () => {
      const p1 = parseAuthorName("Donald E. Knuth");
      expect(p1.firstName).toBe("Donald E.");
      expect(p1.lastName).toBe("Knuth");

      const p2 = parseAuthorName("Knuth, Donald E.");
      expect(p2.firstName).toBe("Donald E.");
      expect(p2.lastName).toBe("Knuth");

      const p3 = parseAuthorName("Google Brain Team");
      expect(p3.isInstitution).toBe(true);
      expect(p3.fullName).toBe("Google Brain Team");

      const p4 = parseAuthorName("Martin Luther King, Jr.");
      expect(p4.firstName).toBe("Martin Luther");
      expect(p4.lastName).toBe("King Jr.");
      expect(p4.fullName).toBe("Martin Luther King Jr.");
    });

    it("should clean author names from OCR junk, footnote markers, and emails", () => {
      expect(cleanAuthorName("Karen Simonyan 1,2*")).toBe("Karen Simonyan");
      expect(cleanAuthorName("Andrew Zisserman *†")).toBe("Andrew Zisserman");
      expect(cleanAuthorName("1. Ashish Vaswani")).toBe("Ashish Vaswani");
      expect(cleanAuthorName("Jane Doe (corresponding author)")).toBe(
        "Jane Doe",
      );
      expect(cleanAuthorName("John Doe <john@ox.ac.uk>")).toBe("John Doe");
      expect(cleanAuthorName("Prof. Dr. Donald E. Knuth, PhD")).toBe(
        "Donald E. Knuth",
      );
      expect(cleanAuthorName("Jakob Uszkoreit 1")).toBe("Jakob Uszkoreit");
    });

    it("should reject noise author names, affiliations, and OCR artifacts", () => {
      expect(isNoiseAuthorName("A B S T R A C T")).toBe(true);
      expect(isNoiseAuthorName("A BSTRACT")).toBe(true);
      expect(isNoiseAuthorName("ABSTRACT")).toBe(true);
      expect(isNoiseAuthorName("Visual Geometry Group")).toBe(true);
      expect(isNoiseAuthorName("Department of Engineering Science")).toBe(true);
      expect(
        isNoiseAuthorName(
          "University of Oxford, Department of Engineering Science",
        ),
      ).toBe(true);
      expect(isNoiseAuthorName("Keywords")).toBe(true);
      expect(isNoiseAuthorName("References")).toBe(true);
      expect(isNoiseAuthorName("Karen Simonyan")).toBe(false);
      expect(isNoiseAuthorName("Andrew Zisserman")).toBe(false);

      expect(cleanAuthorName("A B S T R A C T")).toBe("");
      expect(cleanAuthorName("Author: A BSTRACT")).toBe("");
      expect(cleanAuthorName("Visual Geometry Group")).toBe("");

      expect(
        splitAuthorString(
          "Karen Simonyan, Andrew Zisserman, A BSTRACT, Visual Geometry Group",
        ),
      ).toEqual(["Karen Simonyan", "Andrew Zisserman"]);
    });

    it("should split composite author strings with semicolon, and, &, and commas correctly", () => {
      // Semicolon
      expect(splitAuthorString("Simonyan, Karen; Zisserman, Andrew")).toEqual([
        "Simonyan, Karen",
        "Zisserman, Andrew",
      ]);

      // Conjunctions with Oxford comma
      expect(
        splitAuthorString("Ashish Vaswani, Noam Shazeer, and Niki Parmar"),
      ).toEqual(["Ashish Vaswani", "Noam Shazeer", "Niki Parmar"]);

      // Conjunction with ampersand
      expect(
        splitAuthorString("Vaswani, Ashish and Shazeer, Noam & Parmar, Niki"),
      ).toEqual(["Vaswani, Ashish", "Shazeer, Noam", "Parmar, Niki"]);

      // Two forward authors
      expect(splitAuthorString("Karen Simonyan, Andrew Zisserman")).toEqual([
        "Karen Simonyan",
        "Andrew Zisserman",
      ]);

      // Single inverted author
      expect(splitAuthorString("Simonyan, Karen")).toEqual(["Simonyan, Karen"]);

      // Inverted pairs with initials
      expect(splitAuthorString("Vaswani, A., Shazeer, N., Parmar, N.")).toEqual(
        ["Vaswani, A.", "Shazeer, N.", "Parmar, N."],
      );
    });

    it("should format authors for UI display without confusing mid-name commas", () => {
      // Inverted authors become natural for UI joining
      expect(
        formatAuthors(["Simonyan, Karen", "Zisserman, Andrew"]),
      ).toBe("Karen Simonyan, Andrew Zisserman");

      // Single composite string is split and formatted
      expect(
        formatAuthors(
          "Ashish Vaswani; Noam Shazeer; Niki Parmar; Jakob Uszkoreit",
        ),
      ).toBe("Ashish Vaswani, Noam Shazeer, Niki Parmar et al.");

      // CSL-JSON objects
      expect(
        formatAuthors([
          { family: "Vaswani", given: "Ashish" },
          { family: "Shazeer", given: "Noam" },
        ]),
      ).toBe("Ashish Vaswani, Noam Shazeer");

      // Empty or invalid returns dash
      expect(formatAuthors(null)).toBe("—");
      expect(formatAuthors([])).toBe("—");
    });

    it("should normalize authors from string or object arrays", () => {
      const res = normalizeAuthors(["A. Turing", "A. Lovelace"]);
      expect(res).toEqual(["A. Turing", "A. Lovelace"]);

      const resObj = normalizeAuthors(undefined, [
        { firstName: "Alan", lastName: "Turing" },
        { name: "Ada Lovelace" },
      ]);
      expect(resObj).toEqual(["Alan Turing", "Ada Lovelace"]);
    });

    it("should format creator compact (et al. format)", () => {
      expect(formatCreatorCompact(["Knuth"])).toBe("Knuth");
      expect(formatCreatorCompact(["Knuth", "Dijkstra"])).toBe(
        "Knuth & Dijkstra",
      );
      expect(formatCreatorCompact(["Knuth", "Dijkstra", "Turing"])).toBe(
        "Knuth et al.",
      );
    });
  });

  describe("Identifiers Domain (identifiers.ts)", () => {
    it("should sanitize and validate DOIs properly", () => {
      expect(cleanDoi("https://doi.org/10.1145/123456.789")).toBe(
        "10.1145/123456.789",
      );
      expect(cleanDoi("doi:10.1000/182")).toBe("10.1000/182");
      expect(isValidDoi("10.1145/123456.789")).toBe(true);
      expect(isValidDoi("not-a-doi")).toBe(false);
    });

    it("should extract arXiv ID and create PDF URL", () => {
      expect(extractArxivId("arXiv:2301.07041v2")).toBe("2301.07041v2");
      expect(extractArxivId("https://arxiv.org/abs/2301.07041")).toBe(
        "2301.07041",
      );
      expect(getArxivPdfUrl("2301.07041")).toBe(
        "https://arxiv.org/pdf/2301.07041.pdf",
      );
    });

    it("should clean title and normalize title case", () => {
      expect(cleanPaperTitle("  A Study on   Deep Learning\n\r ")).toBe(
        "A Study on Deep Learning",
      );
      expect(normalizeTitleCase("attention is all you need")).toBe(
        "Attention Is All You Need",
      );
    });

    it("should normalize spaced hyphens and OCR gaps in paper titles", () => {
      expect(cleanPaperTitle("Large - Scale Image Recognition")).toBe(
        "Large-Scale Image Recognition",
      );
      expect(cleanPaperTitle("Auto - Encoding Variational Bayes")).toBe(
        "Auto-Encoding Variational Bayes",
      );
      expect(
        cleanPaperTitle(
          "Very Deep Convolutional Networks for Large - Scale Image Recognition",
        ),
      ).toBe(
        "Very Deep Convolutional Networks for Large-Scale Image Recognition",
      );
    });
  });

  describe("Citations Domain (citations.ts)", () => {
    it("should generate valid BibTeX citation keys", () => {
      const item = {
        title: "Attention Is All You Need",
        authors: ["Vaswani, Ashish", "Shazeer, Noam"],
        year: 2017,
      };
      const key = generateCitationKey(item);
      expect(key).toBe("vaswani2017attention");
    });

    it("should disambiguate citation keys with a, b, c suffixes when collisions exist", () => {
      const item = {
        title: "Attention Is All You Need",
        authors: ["Vaswani, Ashish"],
        year: 2017,
      };
      const existing = new Set(["vaswani2017attention"]);
      const key2 = generateCitationKey(item, existing);
      expect(key2).toBe("vaswani2017attentiona");

      existing.add("vaswani2017attentiona");
      const key3 = generateCitationKey(item, existing);
      expect(key3).toBe("vaswani2017attentionb");
    });

    it("should transliterate author surname and clean diacritics", () => {
      expect(toAsciiKeyPart("Schrödinger")).toBe("schrodinger");
      expect(toAsciiKeyPart("Nguyễn")).toBe("nguyen");
    });
  });

  describe("Deep Metadata Diff & Asset Aggregation (diff.ts)", () => {
    it("should inspect differences and flag conflicts correctly", () => {
      type DiffItem = Parameters<typeof inspectItemDifferences>[0][number];
      const master: DiffItem = fromAny({
        id: "master-1",
        title: "Master Title",
        abstract: "A very detailed abstract of the research.",
        year: 2022,
        doi: "10.1000/abc",
      });
      const candidate: DiffItem = fromAny({
        id: "candidate-2",
        title: "Candidate Title",
        abstract: "Short abstract",
        year: 2022,
        doi: "",
      });

      const result = inspectItemDifferences([master, candidate], master.id);
      expect(result.hasConflicts).toBe(true);
      expect(result.conflictCount).toBeGreaterThan(0);

      // Title has conflict
      const titleDiff = result.fields.find((f) => f.key === "title");
      expect(titleDiff?.hasConflict).toBe(true);

      // Abstract recommends the longer one (master)
      const abstractDiff = result.fields.find((f) => f.key === "abstract");
      expect(abstractDiff?.recommendedItemId).toBe(master.id);
    });

    it("should non-destructively aggregate assets", () => {
      type AssetItem = Parameters<typeof aggregateItemAssets>[0][number];
      const item1: AssetItem = fromAny({
        id: "1",
        tags: ["AI", "Robotics"],
        collectionId: "col-1",
        attachments: [{ id: "f1" }],
        notes: [{ id: "n1" }],
      });
      const item2: AssetItem = fromAny({
        id: "2",
        tags: ["Robotics", "Control"],
        collectionIds: ["col-2"],
        attachments: [{ id: "f2" }],
        notes: [{ id: "n2" }, { id: "n3" }],
      });

      const summary = aggregateItemAssets([item1, item2]);
      expect(summary.totalTags).toBe(3); // 'AI', 'Robotics', 'Control'
      expect(summary.tags).toContain("AI");
      expect(summary.tags).toContain("Robotics");
      expect(summary.tags).toContain("Control");
      expect(summary.totalCollections).toBe(2); // 'col-1', 'col-2'
      expect(summary.totalFiles).toBe(2);
      expect(summary.totalNotes).toBe(3);
    });
  });

});
