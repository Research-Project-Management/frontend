# Flux Frontend

Web client for Flux, built with Next.js 16 (App Router), React 19, TailwindCSS 4, Radix UI, TanStack Query, Zustand, and CodeMirror 6.

## Workspace Shell

Standard application routes under `src/app/(app)/` render inside an inset dual-space shell (`src/features/shell/`):

- **Global Topbar (`44px`)**: Houses `SpaceSwitcher` (`Personal Space` vs. `Project Space`), centered command search (`Ctrl/Cmd+K`), and account controls.
- **Global Activity Rail (`68px` desktop / `56px` mobile bottom bar)**: Navigates across the five primary subsystems (`Projects`, `AI`, `Library`, `Experiments`, `Pages`) and `Settings`.
- **Inset Workspace Frame**: Wraps each active subsystem with an optional collapsible `240px` secondary sidebar, a right-side `CompanionDrawer` (`Ctrl/Cmd+J`), and a floating quick-tools hub (`StickyDock` for AI, chat, and stickies).
- **Full-Viewport Mode**: Routes under `src/app/(editor)/` and `/library/papers/[paperId]` omit the outer shell so the split-pane LaTeX editor and PDF reader occupy the full viewport.

## Layer Boundaries

| Directory | Responsibility | Boundary Rule |
| :--- | :--- | :--- |
| `src/app/` | Route groups: `(marketing)`, `(auth)`, `(app)`, `(editor)` | Thin route wiring and layouts only. |
| `src/features/` | Domain modules (`projects`, `library`, `experiments`, `pages`, `editor`, `ai`, `chat`, `storage`, `settings`, `shell`, `auth`) | Cross-subsystem calls go through public `index.ts` entrypoints or command buses. |
| `src/shared/` | UI primitives, layout blocks, hooks, styles, and utilities | Must not import from `src/features/*`. |
| `scripts/gates/` | AST quality gates (`no-ts-ignore`, `no-unknown`, `empty-catch`, `file-size`) | Executed before commits and in CI. |

Domain logic under `src/features/**/domain/**` is kept framework-agnostic and may not import `next/*` modules.

## LaTeX Editor Engine

The authoring surface (`src/features/editor/core/engine/`) wraps CodeMirror 6 behind a typed adapter with four runtime optimizations:

1. **Single-instance `EditorView`**: Switching `.tex` tabs swaps `EditorState` via `view.setState(...)` without unmounting the DOM. Documents larger than `32 KB` coalesce `doc.toString()` reads onto `requestAnimationFrame` and flush synchronously before tab switches or compilation.
2. **Lossless Visual Mode**: Toggling between `Code Editor` and `Visual Editor` reconfigures a CM6 compartment in `0ms` while keeping the raw `.tex` buffer intact. StateFields and ViewPlugins render a collapsible preamble header, section typography, interactive `KaTeX` math, editable figure/table cards, list/quote blocks, and `\cite` / `\ref` chips through `ChangeSet.mapPos`.
3. **In-editor AI Proposals**: Renders localized diff blocks inside the active buffer with `Accept [Tab]` and `Reject [Esc]` actions.
4. **On-demand Keymaps**: `@replit/codemirror-vim` is loaded dynamically only when Vim mode is enabled.

## Quick Start

Requires Node.js 22+, `pnpm` 10.27+, and a running `backend` instance on `http://localhost:18300` (plus `ai` on `http://localhost:18420` for assistant features).

```bash
pnpm install
pnpm run dev
```

Starts the Turbopack development server at `http://localhost:18295` (`pnpm run dev:webpack` is available as a fallback). Static `Inter` and `IBM Plex Mono` `WOFF2` fonts load locally via `next/font/local`.

## Verification

```bash
# Fast check: oxlint + AST gates + changed Vitest suites
pnpm run verify:quick

# Scoped feature check (run `pnpm run verify:module list` to list targets)
pnpm run verify:module editor --fast

# Full pre-PR suite: type-aware oxlint, AST gates, depcruise, jscpd, tsc, Next.js build
pnpm run verify:ci
```
