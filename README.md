# Flux Frontend

Web client for Flux, built with Next.js 16 (App Router), React 19, TailwindCSS 4, Radix UI, TanStack Query, Zustand, and CodeMirror 6.

The client implements a dual-context workspace shell (`Personal Space` and `Project Space`) alongside full-viewport authoring and reading surfaces for multi-file LaTeX manuscripts and academic PDFs. Local UI fonts (`Inter` and `IBM Plex Mono`) are bundled as static `WOFF2` assets via `next/font/local` to avoid external network requests and layout shifts.

## Architecture

- **Spatial Shell (`src/features/shell/`, `src/app/(app)/`)**
  - A `44px` global topbar (`SpaceSwitcher`, centered command search `Ctrl/Cmd+K`, account controls) and a `68px` vertical rail routing across the five primary subsystems (`Projects`, `AI`, `Library`, `Experiments`, `Pages`) plus `Settings`.
  - Feature workspaces render inside an inset frame with collapsible `240px` secondary sidebars, a right-hand `CompanionDrawer` (`Ctrl/Cmd+J`), and a floating quick-tools dock (`StickyDock` for AI, team chat, and stickies).
  - Entering `(editor)` or `/library/papers/[paperId]` bypasses the outer shell chrome to give the split-pane LaTeX editor and PDF reader 100% of the viewport.

- **CodeMirror 6 LaTeX Engine (`src/features/editor/core/engine/`)**
  - **Zero-remount tab switching** — Document tabs swap `EditorState` instances onto a single persistent `EditorView` via `view.setState(...)`, preserving DOM mounts and scroll state. Buffers exceeding `32 KB` coalesce `doc.toString()` reads onto `requestAnimationFrame` with synchronous flush before tab swaps or compilation.
  - **Lossless Visual Mode** — Reconfigures a dedicated CM6 compartment in `0ms` without touching the underlying `.tex` text. StateFields and ViewPlugins render collapsible document preambles, headings, interactive `KaTeX` formulas, editable figure/table preview cards, list/quote environments, and `\cite` / `\ref` badges, mapping positions incrementally through `ChangeSet.mapPos`.
  - **In-place AI Diffs & Lazy Vim** — Renders proposed edits directly in the buffer with `Accept [Tab]` / `Reject [Esc]` controls, and loads `@replit/codemirror-vim` dynamically only when Vim keybindings are enabled.

- **Directory Layout**
  - `src/app/` — Route groups: `(marketing)`, `(auth)`, `(app)`, and `(editor)`
  - `src/features/` — Isolated domain slices (`projects`, `library`, `experiments`, `pages`, `editor`, `ai`, `chat`, `storage`, `settings`, `shell`, `auth`)
  - `src/shared/` — Design-system primitives, layout blocks, hooks, and utilities (enforced free of `src/features/*` imports)
  - `scripts/gates/` — Custom AST gates (`no-ts-ignore`, `no-unknown`, `empty-catch`, `file-size`)

## Quick Start

### Requirements

- Node.js 22+
- `pnpm` 10.27+
- Running `backend` (`http://localhost:18300`) and optional `ai` (`http://localhost:18420`) services

### Run Locally

```bash
pnpm install
pnpm run dev
```

The development server starts with Turbopack on `http://localhost:18295` (`pnpm run dev:webpack` is available as a fallback).

## Development

```bash
# Fast gate: oxlint + AST gates + changed Vitest suites
pnpm run verify:quick

# Verify a single feature slice
pnpm run verify:module editor --fast

# Full pre-PR verification (type-aware oxlint, gates, depcruise, jscpd, tsc, production build)
pnpm run verify:ci
```

### Guardrails

- `src/shared/` must never import from `src/features/`, and `**/domain/**` must remain free of `next/*` runtime imports (checked via `pnpm run verify:arch`).
- Styling follows [DESIGN.md](../DESIGN.md): semantic CSS tokens only, `600` maximum font weight, `#FCFCFB` (`--canvas-editor`) on reading/writing surfaces, and zero motion inside editor/reader viewports.
