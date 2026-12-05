# Feature Specification: Library Kernel + 4 Subsystems Restructuring

**Feature Branch**: `001-library-subsystems`
**Created**: 2026-12-05
**Status**: Draft — Ready for Execution
**Target Scope**: `frontend/src/features/library/**`, `frontend/src/app/(app)/library/**`, 4 external consumers, 14 unit test files

---

## 1. Problem Statement & Motivation

`frontend/src/features/library` (184 files, ~82,900 lines) currently has **0 layer-inversion violations** (baseline commit `f7622584`), but 73 files belonging to 4 distinct functional subsystems (`curation`, `feeds`, `ingestion`, `reader`) remain scattered across top-level `types/`, `domain/`, `sdk/`, `core/`, and `ui/` folders. In addition:
1. `sdk/queries/{reader,ingestion}.queries.ts` still invoke `toast` (`sonner`) directly, preventing `sdk/` from being 100% headless.
2. `frontend/eslint.config.mjs` enforces strict layer boundaries for `features/editor` and `features/ai`, but has no layer-boundary rules for `features/library`.
3. There is no automated UI/UX lock verification proving that structural refactoring preserves 100% of rendered JSX, styling, and interaction behavior.

---

## 2. User Scenarios & Acceptance Criteria

### Scenario 1 — Zero UI/UX Regression (P0 — Mandatory)
- **Given** a clean Git baseline at commit `f7622584` and a SHA-256 snapshot of all 87 `.tsx` component bodies (excluding `import` lines)
- **When** all 4 subsystems are extracted into `features/library/subsystems/{curation,feeds,ingestion,reader}/`
- **Then** the UI/UX Lock Script reports **87/87 `.tsx` files with 100% identical body hashes**, and `git diff -M` confirms that every moved `.tsx` file contains only `import` path updates.

### Scenario 2 — 100% Headless SDK Layer (P1)
- **Given** `sdk/queries/reader.queries.ts` and `sdk/queries/ingestion.queries.ts`
- **When** `NotificationPort` is introduced in `sdk/ports.ts` and wired to `sonner` in `core/coordinator/ports.bootstrap.ts`
- **Then** zero files in `features/library/sdk/**` (and `subsystems/*/sdk/**`) import `sonner` or any UI library.

### Scenario 3 — Automated ESLint Layer Enforcement (P1)
- **Given** `frontend/eslint.config.mjs`
- **When** layer-boundary rules for `features/library/**` are added
- **Then** any future attempt to violate `types -> domain`, `domain -> sdk/core/ui`, `sdk -> core/ui/external`, `core/{store,manager} -> sdk/ui`, or `ui -> sdk/external` fails ESLint immediately.

### Scenario 4 — Subsystem Isolation Matching `features/editor` (P1)
- **Given** the 4 subsystems (`curation` 7 files, `feeds` 11 files, `ingestion` 15 files, `reader` 40 files)
- **When** each subsystem is moved into `features/library/subsystems/<name>/{types,domain,sdk,core,ui}`
- **Then** `depcruise`, `oxlint`, `eslint`, `tsc --noEmit` (library scope), and all unit tests in `tests/unit/library` and `tests/unit/reader` pass with zero new errors or circular dependencies.

---

## 3. Functional Requirements

- **FR-001 (UI/UX Lock Script):** Provide a deterministic verification script that snapshots and compares SHA-256 hashes of every `.tsx` file body (stripping `import` statements) across `features/library` and `app/(app)/library`.
- **FR-002 (NotificationPort):** Extract all `sonner` toast calls out of `sdk/queries/` into `NotificationPort` in `sdk/ports.ts`, registered in `core/coordinator/ports.bootstrap.ts`.
- **FR-003 (ESLint Boundary Gates):** Add additive `no-restricted-imports` rules for `features/library/**` in `frontend/eslint.config.mjs` without weakening any existing rules.
- **FR-004 (Architecture Map):** Create `frontend/src/features/library/ARCHITECTURE.md` documenting the 5 layers, Kernel + 4 Subsystems rule, Hollywood Ports, and ACL boundaries.
- **FR-005 (Wave-by-Wave Subsystem Extraction):** Move files strictly in 4 ordered waves:
  1. `subsystems/curation/` (7 files)
  2. `subsystems/feeds/` (11 files)
  3. `subsystems/ingestion/` (15 files; keep `types/ingestion.types.ts` in Kernel)
  4. `subsystems/reader/` (40 files; keep `ui/inspector/PdfPagePreview.tsx` in Kernel)
- **FR-006 (External Consumer & Test Path Updates):** Update the 4 external `src/` consumers (`app/(app)/library/papers/[paperId]/page.tsx`, `features/ai/ui/companion/CompanionDrawer.tsx`, `features/ai/ui/parts/InlineCitation.tsx`, `features/editor/subsystems/citation/hooks/useCitationModal.ts`) and 14 unit test files.
- **FR-007 (Pre-Push Git Audit):** Verify `git status --short`, `git diff -M --stat` (rename similarity 95–100%), and filtered `.tsx` diff (import-only changes) prior to user `git push`.

---

## 4. Out of Scope

- Changing any visual design, JSX markup, Tailwind classes, layout spacing, or UX behavior.
- Splitting large internal files (e.g. `semantic-index.ts`, `cache-patcher.queries.ts`) — deferred to a separate follow-up spec after subsystem boundaries are locked.
- Modifying backend APIs or database schemas.
- Running `git push` automatically (user executes push after reviewing the final Git audit report).

---

## 5. Success Criteria

- **SC-001:** UI/UX Lock Script reports `87/87` `.tsx` files matched (`0` body hash mismatches).
- **SC-002:** Architecture boundary audit reports `0` layer violations and `0` external feature imports outside `core/adapters/*`.
- **SC-003:** `pnpm exec depcruise src/features/library --config .dependency-cruiser.js` passes with `0` violations.
- **SC-004:** `pnpm run verify:oxlint:fast` passes with `0` errors.
- **SC-005:** All unit tests in `tests/unit/library/*` and `tests/unit/reader/*` match or exceed baseline pass rate (no regressions).
- **SC-006:** `git diff -M --stat` shows clean git renames (`R95–R100`) and zero untracked temporary files in `frontend/`.
