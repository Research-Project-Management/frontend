<div align="center">

# Flux

Web application for research workflows: project management, reference management, experiment tracking, LaTeX authoring, and AI assistance.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![CodeMirror](https://img.shields.io/badge/CodeMirror-6-D30707)](https://codemirror.net/)
[![Yjs](https://img.shields.io/badge/Yjs-CRDT-6B4FBB)](https://yjs.dev/)

[1. Overview](#1-overview) · [2. Subsystems](#2-subsystems) · [3. Architecture](#3-architecture) · [4. Getting Started](#4-getting-started)

</div>

<!--
  Live URL & Demo Media:
  <p align="center">
    <a href="https://your-live-url">Live App</a>
  </p>
  <p align="center">
    <img src="./public/demo.gif" alt="Flux" width="100%" />
  </p>
-->

---

## 1. Overview

Research workflows often break down across four friction points:

1. **Tool switching:** Tasks, papers, experiment logs, LaTeX writing, and chat live in separate applications.
2. **Fragmented data:** Artifacts and progress are scattered, making project-wide tracking difficult.
3. **Missing traceability:** Results reported in a paper cannot be traced back to the exact task, reference, and experiment run that produced them.
4. **Lost AI context:** External AI tools do not retain project-specific context, forcing researchers to restate background information repeatedly.

Flux addresses these gaps by linking **projects, papers, experiments, and LaTeX manuscripts** in one entity model with a project-aware AI assistant, organized into **two spaces**:

- **Personal Space:** Private individual workspace across all five subsystems.
- **Project Space:** Shared team workspace with role-based access and multi-user collaboration, without duplicating source data.

This repository contains the **Next.js web client**. Server-side services for the four core subsystems live in the `backend` repository, and the AI service lives in the `ai` repository.

---

## 2. Subsystems

Flux consists of four lifecycle subsystems (**Plan → Read → Experiment → Write**) and one cross-cutting **AI Assistant**.

| # | Subsystem | Core Capabilities |
| :-: | :--- | :--- |
| **1** | **Project Management** (`Projects`) | Manage work items across 5 views (`Kanban`, `List`, `Table`, `Calendar`, `Gantt`), track project progress, and communicate with team members. |
| **2** | **Paper Library** (`Library`) | Manage papers with automated PDF/DOI metadata extraction, export citations, and annotate PDFs in the paper reader. |
| **3** | **Experiment Management** (`Experiments`) | Track experiment runs with versioned artifacts, compare metrics across runs, and export LaTeX tables with reproducibility capsules. |
| **4** | **Writing Management** (`Writing`) | Write academic papers with LaTeX, compile live PDF previews, and collaborate in real time. |
| **5** | **AI Assistant** (`AI`) | Answer queries with verified citations (RAG and web search), assist with project, library, and experiment workflows, and propose inline LaTeX edits. |

---

## 3. Architecture

![Flux Architecture](./public/architecture.svg)

| Component | Role |
| :--- | :--- |
| **Client** | Next.js web application for the 5 subsystems (`frontend` repository). |
| **Nginx** | Reverse proxy routing HTTP requests to `Backend` and WebSocket connections to `Realtime`. |
| **Backend** | REST API, `LaTeX Service` (PDF compilation), `Realtime` (WebSocket/Yjs sync), `Worker` (async jobs), `Redis`, and `PostgreSQL` (`backend` repository). |
| **AI Service** | Multi-agent assistant, `Worker` (indexing jobs), `Qdrant` (vector search), `Redis`, and `PostgreSQL` (`ai` repository). |

---

## 4. Getting Started

### Prerequisites
- Node.js `22+`, `pnpm 10.27+`
- Running `backend` (`http://localhost:18300`) and `ai` (`http://localhost:18420`) services

### Environment
Create `.env`:

```env
NEXT_PUBLIC_API_URL=http://localhost:18300
NEXT_PUBLIC_REALTIME_URL=http://localhost:18300
NEXT_PUBLIC_SIGNALING_SERVER=http://localhost:18300
```

### Run

```bash
pnpm install
pnpm run dev
```

App runs at `http://localhost:18295` (Turbopack). Deployed on **Vercel** (`vercel.json`).
