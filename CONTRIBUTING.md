# Contributing to EasyFlowy

Thanks for your interest in improving this tool.

## Development setup

```bash
npm install
npm run dev            # local dev server on http://localhost:3000
```

## Before opening a pull request

All of these must pass:

```bash
npm run lint           # ESLint
npm run typecheck      # TypeScript (strict)
npm test               # diagram model tests
npm run build          # static export build
npm run test:browser   # Playwright suite (requires a local Chromium install)
```

## Guidelines

- Keep the app fully client-side: no server APIs, no analytics, no tracking.
- Keep the editor in `src/easyflowy/` self-contained: it must not import from `src/app/`, and it must not save anything itself.
- Every user-facing string exists in both English and Spanish (`src/easyflowy/strings.ts`, `src/easyflowy/catalog.ts`, `src/app/workspace.tsx`).
- New styles go under `.easyflowy` with an `ef-` class name.
- A change to the diagram format keeps old diagrams readable through `normalizeDiagram`.
