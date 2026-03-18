# /plan-ui

Plan the implementation of the web UI for the Figma Extractor tool.

## Context

The goal is a browser-based UI where:
- User enters `FIGMA_TOKEN` and `FILE_KEY` via a form
- On submit, the extraction pipeline runs on the server
- Progress is shown live (loading state)
- On completion, the `design-system/` output is zipped and auto-downloaded

## Architecture decisions to resolve

Before planning implementation, think through:

1. **Backend framework** — Express.js is the natural fit given the existing Node.js codebase.
   Consider whether `extract-figma.js` and `organize-assets.js` should be refactored into
   importable modules or kept as standalone scripts (child_process.spawn vs require).

2. **Progress streaming** — Options:
   - Server-Sent Events (SSE): simple, unidirectional, works without WebSocket
   - WebSocket: bidirectional but heavier
   - Polling: simplest but not real-time
   Recommendation: SSE for progress, since we only need server → client updates.

3. **ZIP generation** — Use the `archiver` npm package to stream a zip of the
   `design-system/` output to the browser response.

4. **Concurrency** — The pipeline is stateful (writes to `design-system/`). If multiple
   users run it simultaneously, outputs will collide. Plan for:
   - Per-session temp directories
   - A job queue (or simply reject concurrent requests initially)

5. **Frontend** — Keep it minimal:
   - Plain HTML + vanilla JS, or a single React/Vue component
   - No build step preferred for a simple tool

## Prompt

Given the existing codebase (see CLAUDE.md for full context), produce a detailed
implementation plan for the web UI feature:

1. What new files need to be created?
2. What changes are needed to `extract-figma.js` and `organize-assets.js` to make them
   importable as modules (export their `main()` functions)?
3. What is the API surface (routes, request/response shapes)?
4. What is the ZIP structure — which files/folders should be included?
5. What npm packages are needed?
6. What does the UI look like — describe the components and states?

Output a structured plan with numbered steps and file paths. Do not write code yet —
confirm the plan first.
