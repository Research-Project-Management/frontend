# Library Feature Architecture (Kernel + 4 Subsystems)

`frontend/src/features/library` follows a strict **one-way layered architecture** combined with the **Kernel + Subsystems** modularity pattern (matching `features/editor/subsystems/*`).

## 1. Layer Order (Strictly One-Way)

`app/(app)/library` → `ui/` → `core/coordinator/` → `core/{store, manager, adapters}` & `sdk/` → `domain/` → `types/`

- **`types/`**: 100% pure TypeScript contracts (`type` / `interface`). Zero runtime imports from `domain/`, `sdk/`, `core/`, or `ui/`.
- **`domain/`**: Pure TypeScript business rules, policies, schemas, and algorithms. Zero `react`, `next/*`, `sdk/`, `core/`, or `ui/`.
- **`sdk/`**: 100% headless transport (`clients/`), TanStack Query (`queries/`), `query-keys.ts`, and upward ports (`ports.ts`). Zero `core/`, `ui/`, `sonner`, or external `@/features/*`.
- **`core/`**:
  - `adapters/`: Single **Anti-Corruption Layer (ACL)** for external features (`space.adapter.ts`, `project-context.adapter.ts`, `external-features.adapter.ts`) and browser storage (`local-storage.adapter.ts`).
  - `store/`: Pure Zustand client UI state (zero `sdk/` or `core/manager/` imports).
  - `manager/`: Generic Undo/Redo Command Manager (zero `sdk/` imports).
  - `coordinator/`: Use-case orchestration + **`ports.bootstrap.ts`** (the single Composition Root).
- **`ui/`**: Presentation components only (zero `sdk/` or direct external `@/features/*` imports).

## 2. Hollywood Principle Ports (`sdk/ports.ts`)

Lower layers never import upper layers. They define Ports and invoke them ("Don't call us, we'll call you"); `core/coordinator/ports.bootstrap.ts` wires all concrete implementations:
1. `BinaryCachePort` (`http.client` → `reader-storage.adapter`)
2. `IngestionProgressPort` (`ingestion-polling` → `process-modal.store` & toast)
3. `FeedHydrationObserver` (`catalog`/`ingestion` queries → `feeds.store`)
4. `DraftCacheClearListener` (`command.manager` & queries → `curation` draft cache)
5. `NavigationPrefetchPort` (`cache-patcher` → `features/shell` prefetcher)
6. `ExternalIntegrationPort` (`ingestion` → `features/settings` Zotero/Mendeley)
7. `NotificationPort` (`sdkNotify` → `sonner` toast)

## 3. Kernel + 4 Subsystems (`subsystems/*`)

- **Kernel**: Shared contracts, catalog (`items`, `collections`, `saved-searches`, `citations`, `tags`, `notes`, `metadata`), `inspector`, `shell`, `sdk/ports.ts`, `core/adapters/*`.
- **4 Subsystems**:
  - `subsystems/curation/` — Duplicates, Diff/Merge, Retraction
  - `subsystems/feeds/` — RSS/Atom Feeds, parser, read tracking
  - `subsystems/ingestion/` — Upload, DOI/arXiv, Polling, External Sync, Import Personal
  - `subsystems/reader/` — PDF/EPUB/Snapshot viewer, Annotations, Ink, Semantic Index, OPFS/IDB cache
- **Rule**: Subsystems may import from Kernel; Kernel and sibling subsystems must never import into another subsystem's internals (reverse hooks go through `sdk/ports.ts`).
