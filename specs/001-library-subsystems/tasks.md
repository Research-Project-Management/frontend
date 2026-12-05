# Tasks: Library Kernel + 4 Subsystems Restructuring

**Input**: Design documents from `frontend/specs/001-library-subsystems/`
**Prerequisites**: [spec.md](./spec.md), [plan.md](./plan.md), [constitution.md](../../.specify/memory/constitution.md)
**Baseline**: Git commit `f7622584` (clean working tree)

---

## Phase 0: UI/UX Lock & Baseline Setup

- [ ] **T001** Verify `frontend/` working tree is clean (`git status --short`) at baseline `f7622584`.
- [ ] **T002** Create deterministic UI/UX Lock Script (`ui_lock.cjs` in scratch dir) that strips leading `import` statements and hashes the body of every `.tsx` file in `features/library` & `app/(app)/library`.
- [ ] **T003** Run `ui_lock.cjs --snapshot` to lock baseline SHA-256 hashes for all 87 `.tsx` files.

**Checkpoint 0:** Baseline snapshot saved (`87` `.tsx` files locked).

---

## Phase 1: Headless SDK, ESLint Boundary Gates & Architecture Doc (0% UI Touch)

- [ ] **T004** Add `NotificationPort` (`loading`, `success`, `error`, `info`, `dismiss`) + `registerNotificationPort` + `getNotificationPort` to `frontend/src/features/library/sdk/ports.ts`.
- [ ] **T005** Wire `sonner` (`toast`) into `registerNotificationPort` inside `frontend/src/features/library/core/coordinator/ports.bootstrap.ts`.
- [ ] **T006** [P] Remove `sonner` from `frontend/src/features/library/sdk/queries/reader.queries.ts` and route through `getNotificationPort()`.
- [ ] **T007** [P] Remove `sonner` from `frontend/src/features/library/sdk/queries/ingestion.queries.ts` and route through `getNotificationPort()`.
- [ ] **T008** Add additive `library-layer-*` boundary rules to `frontend/eslint.config.mjs` (locking `types`, `domain`, `sdk`, `core/{store,manager}`, `ui`, and `subsystems/*`).
- [ ] **T009** [P] Create `frontend/src/features/library/ARCHITECTURE.md` (~35 lines).
- [ ] **T010** Run Phase 1 gate: `ui_lock.cjs --verify` + `pnpm run verify:oxlint:fast` + `pnpm exec eslint src/features/library src/app/(app)/library` + `pnpm exec depcruise src/features/library --config .dependency-cruiser.js`.

**Checkpoint 1:** `sdk/` is 100% Headless, ESLint enforces all layer boundaries, `87/87` `.tsx` hashes unchanged.

---

## Phase 2: Wave-by-Wave Subsystem Extraction (Pure Move + Import Rewrite)

### Wave 2.1 — `subsystems/curation/` (7 files)
- [ ] **T011** Move 7 curation files via `git mv` into `frontend/src/features/library/subsystems/curation/{domain,sdk,core,ui}/`.
- [ ] **T012** Rewrite all imports across `frontend/src/` and `frontend/tests/` pointing to moved curation files.
- [ ] **T013** Wave 2.1 Gate: `ui_lock.cjs --verify` + `depcruise` + `oxlint` + `vitest run tests/unit/library/library.test.ts tests/unit/library/library-domain.test.ts tests/unit/library/item-row-actions.test.tsx`.

### Wave 2.2 — `subsystems/feeds/` (11 files)
- [ ] **T014** Move 11 feeds files via `git mv` into `frontend/src/features/library/subsystems/feeds/{domain,sdk,core,ui}/`.
- [ ] **T015** Rewrite all imports across `frontend/src/` and `frontend/tests/` pointing to moved feeds files.
- [ ] **T016** Wave 2.2 Gate: `ui_lock.cjs --verify` + `depcruise` + `oxlint` + `vitest run tests/unit/library/feeds-enhancements.test.ts`.

### Wave 2.3 — `subsystems/ingestion/` (15 files)
- [ ] **T017** Move 15 ingestion files (incl. `AddLinkModal.tsx`, `import-personal/*`; keeping `types/ingestion.types.ts` in Kernel) via `git mv` into `frontend/src/features/library/subsystems/ingestion/{sdk,core,ui}/`.
- [ ] **T018** Rewrite all imports across `frontend/src/` (incl. `features/editor/subsystems/citation/hooks/useCitationModal.ts`) and `frontend/tests/`.
- [ ] **T019** Wave 2.3 Gate: `ui_lock.cjs --verify` + `depcruise` + `oxlint` + `vitest run tests/unit/library/import-personal-modal.test.tsx tests/unit/library/library.test.ts`.

### Wave 2.4 — `subsystems/reader/` (40 files)
- [ ] **T020** Move 40 reader files (keeping `ui/inspector/PdfPagePreview.tsx` in Kernel) via `git mv` into `frontend/src/features/library/subsystems/reader/{types,domain,sdk,core,ui}/`.
- [ ] **T021** Rewrite all imports across `frontend/src/` (incl. `app/(app)/library/papers/[paperId]/page.tsx`, `features/ai/ui/companion/CompanionDrawer.tsx`, `features/ai/ui/parts/InlineCitation.tsx`) and `frontend/tests/unit/reader/*`.
- [ ] **T022** Wave 2.4 Gate: `ui_lock.cjs --verify` + `depcruise` + `oxlint` + `vitest run --maxWorkers=2 tests/unit/reader`.

**Checkpoint 2:** All 4 subsystems extracted (`73` files moved), `87/87` `.tsx` body hashes 100% identical.

---

## Phase 3: Full Verification & Pre-Push Git Audit

- [ ] **T023** Run full verification suite:
  - `ui_lock.cjs --verify` (`87/87` `.tsx` matched)
  - `pnpm exec depcruise src/features/library --config .dependency-cruiser.js` (`0` violations)
  - `pnpm run verify:oxlint:fast` (`0` errors)
  - `pnpm exec eslint src/features/library src/app/(app)/library` (`0` errors)
  - `pnpm exec vitest run --maxWorkers=2 tests/unit/library tests/unit/reader`
- [ ] **T024** Run Pre-Push Git Audit:
  - `git status --short` (confirm zero stray/untracked temp files)
  - `git diff -M --stat` (confirm `R95–R100` renames for all moved files)
  - Filter `git diff -M -- 'src/features/library/**/*.tsx'` to verify 0 non-import lines changed in any `.tsx` file.
- [ ] **T025** Present final Git Audit & Verification Report for user sign-off before `git push`.
