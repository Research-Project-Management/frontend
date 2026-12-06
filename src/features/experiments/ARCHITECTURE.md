# Experiments Feature Architecture (Kernel + 5 Subsystems)

`frontend/src/features/experiments` follows a strict **closed one-way layered architecture** (`flow 1 luồng, không léo cấp, không gọi ngược lại`) with **1 file = 1 business responsibility** and rule-based naming, mirroring `features/library`.

## 1. Closed Layer Order (Strictly One-Way, Zero Layer Skipping)

`app/(app)/experiments` → `index.ts` → `ui/` → `core/{coordinator, store, view-models}` → (`core/adapters` | `sdk/queries` → `sdk/clients` | `domain`) → `types`

- **`types/*.types.ts`**: 100% pure TypeScript contracts (`type` / `interface`). Zero runtime imports.
- **`domain/*.domain.ts`**: Pure TypeScript business rules, formatters, filters, and calculators. Imports `types/` only. Zero `react`, `next/*`, `sdk/`, `core/`, or `ui/`.
- **`sdk/`**:
  - `keys.ts` & `ports.ts`: Query key factory and upward Hollywood Principle ports (`sdkNotify`, `sdkEnv`). Imports `types/` only.
  - `clients/*.client.ts` (S2): Pure HTTP transport via `@/shared/lib/api`. Zero `queries/`, `core/`, `ui/`, or `sonner`.
  - `queries/*.queries.ts` (S1): Headless TanStack Query & Mutation hooks. Calls `clients/*`, `keys.ts`, and `ports.ts` — never calls `@/shared/lib/api` directly.
- **`core/`**:
  - `adapters/*.adapter.ts`: Single Anti-Corruption Layer (ACL) for external features (`space.adapter.ts`, `notify.adapter.ts`, `env.adapter.ts`).
  - `store/*.store.ts`: Pure Zustand UI state (`ui.store.ts`). Imports `zustand` and `types/` only.
  - `view-models/*.vm.ts`: Pure presentation mappers for UI components. Imports `domain/` and `types/` only.
  - `coordinator/*.coordinator.ts` (+ `ports.bootstrap.ts`): Use-case orchestration hooks combining `sdk/queries`, `core/store`, `core/adapters`, and `domain`.
- **`ui/`**: Pure presentation components (`1 file = 1 business`). Imports `core/{coordinator, store, view-models}`, `types/`, and `@/shared/*` only — never `sdk/`, `domain/`, `core/adapters/`, or external `@/features/*`.

## 2. Kernel + 5 Subsystems (`subsystems/*`)

- **Kernel**: Workspace shell, Experiment Groups, Runs catalog table, Batch selection bar, and Run Inspector.
- **5 Subsystems** (each isolated with its own `types/`, `domain/`, `sdk/`, `core/`, `ui/`):
  1. `subsystems/comparison/` — Multi-run metric comparison, parameter diff matrix, and LaTeX table export
  2. `subsystems/sweeps/` — Hyperparameter sweeps and objective analysis
  3. `subsystems/artifacts/` — Versioned datasets, checkpoints, notebooks, and outputs
  4. `subsystems/reproducibility/` — Standardized lab protocols and reproducibility capsules
  5. `subsystems/telemetry/` — SDK ingestion tokens and Python telemetry integration
- **Subsystem Boundary Rule**: Subsystems may import Kernel contracts at the matching or lower layer; sibling subsystems never import one another.
