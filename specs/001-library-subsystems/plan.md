# Implementation Plan: Library Kernel + 4 Subsystems Restructuring

**Branch**: `001-library-subsystems` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)
**Baseline Commit**: `f7622584` (clean working tree)

---

## 1. Summary

Restructure `frontend/src/features/library` into a **Kernel (111 files) + 4 Independent Subsystems (73 files)** (`curation`, `feeds`, `ingestion`, `reader`) matching `features/editor/subsystems/*`, while making `sdk/` 100% headless via `NotificationPort`, locking layer boundaries in `eslint.config.mjs`, and mathematically guaranteeing **0% UI/UX change** via a SHA-256 UI/UX Lock Script and `git diff -M` audit.

---

## 2. Technical Context

| Dimension | Value |
|---|---|
| Framework | Next.js App Router + React + TypeScript (strict) |
| Server State | TanStack Query (`sdk/queries/*`) |
| Client State | Zustand (`core/store/*`) |
| Testing | Vitest (`tests/unit/library/*`, `tests/unit/reader/*`) |
| Static Gates | Oxlint (`.oxlintrc.json`), ESLint (`eslint.config.mjs`), Dependency Cruiser (`.dependency-cruiser.js`), AST Gates (`scripts/gates/run-gates.ts`) |
| Scope Size | 184 files in `features/library`, 9 files in `app/(app)/library`, 4 external `src/` consumers, 14 test files |

---

## 3. Constitution Check

| Principle | Compliance Strategy | Status |
|---|---|---|
| I. Strict One-Way Layers | Enforced by new `library-layer-*` ESLint rules + `depcruise` | PASS |
| II. Hollywood Principle / DIP | All upward callbacks (`BinaryCache`, `IngestionProgress`, `FeedHydration`, `DraftCacheClear`, `NavigationPrefetch`, `ExternalIntegration`, `Notification`) live in `sdk/ports.ts`, wired in `ports.bootstrap.ts` | PASS |
| III. Single ACL for External Features | Only `core/adapters/{space,project-context,external-features}.adapter.ts` import external `@/features/*` | PASS |
| IV. Kernel + 4 Subsystems | `subsystems/{curation,feeds,ingestion,reader}` may import Kernel; Kernel never imports subsystem internals | PASS |
| V. Zero-Pixel-Change UI Lock | SHA-256 hash of every `.tsx` body (minus `import` lines) verified before and after every Wave | PASS |
| VI. Non-Negotiable Quality Gates | Additive ESLint rules only; full `depcruise` + `oxlint` + `vitest` + `git diff -M` audit | PASS |

---

## 4. Target Directory Architecture

```text
frontend/src/features/library/
├── ARCHITECTURE.md                         # Concise 1-page architecture & port map
├── types/                                  # Kernel pure TS contracts (core, items, item-types, ingestion)
├── domain/                                 # Kernel pure business logic (metadata, creators, citations, identifiers, permissions, collection-tree, saved-search-ast, system-views)
├── sdk/
│   ├── index.ts
│   ├── ports.ts                            # Hollywood Principle Ports Registry (9 ports incl. NotificationPort)
│   ├── query-keys.ts
│   ├── clients/                            # Kernel HTTP clients (http, items, collections, tags, notes, citations, attachments, saved-searches, search-state)
│   └── queries/                            # Kernel TanStack queries (catalog, collections, item-mutations, tags, notes, relations, saved-searches, sync, trash, type-conversion, extraction, cache-patcher, conflict.utils)
├── core/
│   ├── adapters/                           # ACL (space.adapter, project-context.adapter, external-features.adapter, local-storage.adapter)
│   ├── store/                              # Kernel client UI state (ui.store)
│   ├── manager/                            # Generic Undo/Redo engine (command.manager)
│   └── coordinator/                        # ports.bootstrap.ts (Composition Root) + Kernel coordinators (navigation, item-action, batch-action, collection, citation, attachment, facet-filter, inspector, saved-search, shortcuts)
├── ui/                                     # Kernel presentation (LibraryPage, LibraryShellLayout, sidebar, topbar, content, inspector incl. PdfPagePreview, core modals)
└── subsystems/
    ├── curation/                           # 7 files  (domain/, sdk/, core/, ui/)
    ├── feeds/                              # 11 files (domain/, sdk/, core/, ui/)
    ├── ingestion/                          # 15 files (sdk/, core/, ui/)
    └── reader/                             # 40 files (types/, domain/, sdk/, core/, ui/)
```

---

## 5. Phased Execution Design

### Phase 0 — UI/UX Lock Snapshot
- Run scratch Node script `ui_lock.cjs --snapshot`:
  - Scans all `.tsx` files under `frontend/src/features/library` and `frontend/src/app/(app)/library`.
  - Strips leading `import` statements (including multi-line imports) and normalizes `\r\n -> \n`.
  - Computes `SHA-256(body)` keyed by `basename`.
  - Writes immutable baseline snapshot to conversation scratch directory (outside `frontend/` so Git stays clean).

### Phase 1 — Headless SDK + ESLint Gates + `ARCHITECTURE.md`
1. Add `NotificationPort` (`loading`, `success`, `error`, `info`, `dismiss`) to `sdk/ports.ts`, wire `sonner` in `core/coordinator/ports.bootstrap.ts`, and remove `sonner` imports from `sdk/queries/reader.queries.ts` and `sdk/queries/ingestion.queries.ts`.
2. Add 5 additive ESLint flat-config blocks to `frontend/eslint.config.mjs` locking `features/library/{types,domain,sdk,core/store,core/manager,ui}` and `features/library/subsystems/*`.
3. Write `frontend/src/features/library/ARCHITECTURE.md`.
4. Verify: `oxlint`, `eslint`, `depcruise`, `ui_lock.cjs --verify`.

### Phase 2 — Wave-by-Wave Subsystem Extraction (Pure Move + Import Rewrite)
Each wave uses a deterministic Node import-rewriter script + `git mv` (preserving Git rename history), followed by immediate verification:
- **Wave 2.1 (`subsystems/curation` — 7 files):** `diff.ts`, `curation.client.ts`, `curation.coordinator.ts`, `DuplicatesContent.tsx`, `DuplicateMergeInspector.tsx`, `MergeModal.tsx`, `RetractionNoticeModal.tsx`.
- **Wave 2.2 (`subsystems/feeds` — 11 files):** `feed-parser.ts`, `feeds.client.ts`, `feeds.store.ts`, `feeds.coordinator.ts`, `FeedViewCards.tsx`, `FeedViewContent.tsx`, `FeedItemInspector.tsx`, `AddFeedModal.tsx`, `FeedsManagerModal.tsx`, `FeedsListSection.tsx`, `TopbarNewFeedDropdown.tsx`.
- **Wave 2.3 (`subsystems/ingestion` — 15 files):** `ingestion.client.ts`, `external-lookup.client.ts`, `ingestion.queries.ts`, `ingestion-polling.queries.ts`, `process-modal.store.ts`, `ingestion.coordinator.ts`, `file-ingest.strategies.ts`, `AddLinkModal.tsx`, `ExternalSyncModal.tsx`, `ImportPersonalModal.tsx`, `ProcessModal.tsx`, `UploadFilesModal.tsx`, `import-personal/*` (3 files).
- **Wave 2.4 (`subsystems/reader` — 40 files):** `reader.types.ts`, `domain/reader/*` (9 files), `annotations.client.ts`, `reader.queries.ts`, `annotation-history.queries.ts`, `reader-storage.adapter.ts`, `reader.store.ts`, `core/coordinator/reader/*` (4 files), `ReaderPage.tsx`, `ui/reader/**` (20 files).

**External consumers updated across Waves 2.3 & 2.4:**
- `src/app/(app)/library/papers/[paperId]/page.tsx`
- `src/features/ai/ui/companion/CompanionDrawer.tsx`
- `src/features/ai/ui/parts/InlineCitation.tsx`
- `src/features/editor/subsystems/citation/hooks/useCitationModal.ts`
- 14 unit test files under `tests/unit/library/` and `tests/unit/reader/`.

### Phase 3 — Final Verification & Pre-Push Git Audit
1. `ui_lock.cjs --verify` → assert **100% SHA-256 match across all 87 `.tsx` files**.
2. `pnpm exec depcruise src/features/library --config .dependency-cruiser.js` → 0 violations.
3. `pnpm run verify:oxlint:fast` & `pnpm exec eslint src/features/library src/app/(app)/library` → 0 errors.
4. `pnpm exec vitest run --maxWorkers=2 tests/unit/library tests/unit/reader` → verify no regressions.
5. **Pre-Push Git Audit:**
   - `git status --short` (0 untracked temporary files)
   - `git diff -M --stat` (confirm `R95–R100` renames)
   - Automated diff check on `git diff -M -- 'src/features/library/**/*.tsx'` confirming 0 non-import lines changed in any `.tsx` file.
