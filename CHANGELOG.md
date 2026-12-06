# Changelog

## 0.1.0 - 2026-12-05

First release. EasyFlowy starts from the Maroun Diagrams prototype.

- Six diagram types with their own shape panels: strategy and portfolio, sales flow, business operations workflow, process flow, data flow and wireframe.
- Drag-and-drop shapes, labelled connections with three routes, containers that move their contents, resize, duplicate, undo and redo, pan, zoom and fit.
- Bilingual interface (English and Spanish), light and dark themes.
- Diagrams are saved in the browser; any diagram exports to an `.easyflowy.json` file and imports back.
- The editor (`src/easyflowy/`) is self-contained and can be embedded in another React application; it hands every change to its host instead of saving.
- Built with Next.js 16 as a static export, TypeScript strict, on Node.js 22.23.4. Model tests and a Playwright browser suite.
