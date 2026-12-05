# Flux Frontend Library Constitution

## Purpose
This constitution establishes the non-negotiable architectural principles, dependency boundaries, and verification gates governing `frontend/src/features/library` and `frontend/src/app/(app)/library`.

## Core Principles

### Principle I — Strict One-Way Layered Architecture
Dependencies MUST flow strictly in one direction:
`app/(app)/library -> ui -> core/coordinator -> core/{store, manager, adapters} & sdk -> domain -> types`.
- `types/` MUST contain 100% pure TypeScript contracts (`type` / `interface`), with zero runtime imports from `domain/`, `sdk/`, `core/`, or `ui/`.
- `domain/` MUST stay pure TypeScript (zero `react`, `next/*`, `sdk/`, `core/`, `ui/`).
- `sdk/` MUST stay 100% headless (zero `core/`, `ui/`, `sonner`, or external `@/features/*` imports).
- `core/store/` and `core/manager/` MUST NOT import `sdk/` or `ui/`.
- `ui/` MUST NOT import `sdk/` or external `@/features/*` directly.
- `app/(app)/library/` MUST stay thin Next.js App Router entrypoints delegating to `features/library/ui/`.

### Principle II — Hollywood Principle & Dependency Inversion (Ports & Adapters)
Lower layers MUST know nothing about upper layers. Whenever a lower layer (`sdk/`, `core/store/`, `core/manager/`) needs to notify or delegate to an upper layer or external system:
- The lower layer defines a typed Port interface and registration hook (e.g. `sdk/ports.ts`).
- Safe deterministic no-op defaults MUST be provided so lower layers run standalone in unit tests.
- Concrete adapters are wired solely at the single Composition Root (`core/coordinator/ports.bootstrap.ts`).

### Principle III — Single Anti-Corruption Layer (ACL) for Cross-Feature Boundaries
No file inside `features/library/**` outside `core/adapters/*` may import from external features (`@/features/shell`, `@/features/auth`, `@/features/projects`, `@/features/settings`, `@/features/ai`). Heavy external features MUST stay isolated from lightweight adapters (e.g. `space.adapter.ts` separated from `external-features.adapter.ts`).

### Principle IV — Kernel + 4 Subsystems Modularity
`features/library` follows the same `Kernel + subsystems/` architecture as `features/editor`:
- **Kernel:** Shared contracts, catalog core, metadata, collections, saved-searches, citations, inspector, shell layout, `sdk/ports.ts`, `core/adapters/*`.
- **4 Independent Subsystems:** `subsystems/curation`, `subsystems/feeds`, `subsystems/ingestion`, `subsystems/reader`.
- Subsystems MAY import from Kernel; Kernel and sibling subsystems MUST NEVER import into another subsystem's internals (reverse hooks go through `sdk/ports.ts`).

### Principle V — Zero-Pixel-Change UI/UX Guarantee During Structural Refactors
Any structural file-move refactor MUST be protected by a deterministic **UI/UX Lock Script** (SHA-256 hash of every `.tsx` file body excluding `import` lines). Zero characters of JSX, Tailwind classes, styles, props, or event handlers may change.

### Principle VI — Non-Negotiable Quality & Git Gates
- Never weaken existing quality gates (`eslint.config.mjs`, `.dependency-cruiser.js`, `.oxlintrc.json`, `scripts/gates/**`) or bypass hooks (`--no-verify`).
- Every wave MUST pass: UI/UX Lock `--verify`, `depcruise`, `eslint`, `oxlint`, `vitest`, and `git diff -M` rename inspection before proceeding.
