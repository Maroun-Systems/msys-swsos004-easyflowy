# EasyFlowy

<p align="center">
  <a href="#quick-start"><img src="https://img.shields.io/badge/DOCS-QUICK_START-2B59C3?style=for-the-badge" alt="Docs" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/LICENSE-MIT-3E9B4F?style=for-the-badge" alt="License: MIT" /></a>
  <a href="https://www.marounsystems.com"><img src="https://img.shields.io/badge/BUILT_BY-MAROUN_SYSTEMS-A855F7?style=for-the-badge" alt="Built by Maroun Systems" /></a>
</p>

A bilingual (English / Spanish) flow and diagram editor. Draw how a business works: who owns what, how a sale moves, how a team runs its operations, how a process flows, where data goes, and what a screen looks like.

Everything runs in your browser. There are no accounts, no analytics and no server API. Your diagrams stay on your device, and you can export any of them as a file.

## Diagram types

| Type | Shapes |
|---|---|
| Strategy & portfolio | Company, legal entity, business line, product, person, client, retired or parked, group |
| Sales flow | Lead source, stage, touchpoint, decision, won, lost, persona, swimlane |
| Business ops workflow | Start, task, decision, document, system or app, end, swimlane |
| Process flow | Start or end, process step, decision, input or output, document, subprocess, data store, connector, swimlane |
| Data flow | External entity, process, data store, system boundary |
| Wireframe | Screen, header bar, heading, text, button, text field, image, card, list item, tab bar, checkbox |

Every type also has notes.

## Features

- **Drag and drop:** drag a shape from the panel onto the canvas, or click it to drop it in the middle. Double-click empty canvas to add the type's first shape.
- **Connections:** drag from a shape's blue circle onto another shape. Each line takes a label, a curved, right-angle or straight route, solid or dashed style, arrows at one end, both or neither, and fixed sides if you want them.
- **Containers:** swimlanes, groups, system boundaries and screens move with everything inside them.
- **Editing:** resize from the corner, duplicate (Ctrl+D), delete (Del), undo and redo (Ctrl+Z, Ctrl+Shift+Z), connect from the keyboard (C).
- **Canvas:** pan by dragging empty space, zoom with the wheel or the buttons, fit the whole diagram to the screen.
- **Your files:** export a diagram as `.easyflowy.json` and import it again, here or in any other copy of EasyFlowy.
- **Light and dark:** follows your system theme.

## Quick start

Requires Node.js 22 (`.nvmrc` pins 22.23.4).

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Testing

```bash
npm test              # diagram model: normalizing, limits, the shape catalog
npm run test:browser  # Playwright end-to-end suite
npm run lint          # ESLint (Next.js rules)
npm run typecheck     # TypeScript, strict mode
```

## Build and deploy

```bash
npm run build
```

The app is exported as a fully static site to `out/`. Any static host can serve it; no server runtime, database or environment variables are required. `nixpacks.toml` builds it on Node.js 22.23.4.

## Embedding the editor

The editor lives in `src/easyflowy/` and does not depend on the rest of the app. Another React application can copy that folder and render it:

```tsx
import { EasyFlowyEditor, emptyDiagram, type Diagram } from "./easyflowy";

const [diagram, setDiagram] = useState<Diagram>(emptyDiagram("Order intake", "process"));

<div style={{ height: 600 }}>
  <EasyFlowyEditor diagram={diagram} onChange={setDiagram} language="es" />
</div>
```

- The editor never saves anything itself. It hands every change to `onChange`; the host decides where the diagram lives.
- `diagramKey` tells the editor a different diagram was opened, so the view and the undo history start over.
- `editName={false}` hides the name field when the host keeps the name in its own form.
- A shape can carry a `ref`, an identifier from the host application (for example the record the shape stands for). The editor keeps it, marks the shape with a dot and shows the line `describeNode` returns for it.
- Every style sits under the `.easyflowy` class and every class starts with `ef-`, so the host page's styles are not affected. The editor follows `data-theme="dark"` on the page's root element, or the system theme when the page sets none.
- Without React, `createEditor(element, options)` from `src/easyflowy/editor.ts` returns the same editor with `getDiagram`, `setDiagram`, `setLanguage`, `select`, `fit` and `destroy`.

### Diagram format

```json
{
  "format": "easyflowy.diagram.v1",
  "name": "Order intake",
  "mode": "process",
  "nodes": [{ "id": "n1", "shape": "proc.step", "x": 0, "y": 0, "w": 160, "h": 60, "label": "Check stock", "sub": "" }],
  "edges": [{ "id": "c1", "from": "n1", "to": "n2", "label": "", "dashed": false }]
}
```

`normalizeDiagram` reads any stored or imported diagram and returns one the editor can trust: unknown shapes become a plain box, lines whose ends are gone are dropped, and texts, coordinates and counts stay inside `LIMITS` (500 shapes, 1,000 lines).

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router, static export)
- [React 19](https://react.dev) and TypeScript (strict)
- No runtime dependencies beyond React

## Privacy

Diagrams are stored in your browser's `localStorage` under the `easyflowy.library.v1` key, and the interface language under `easyflowy.lang`. Clearing your browser data removes them; export the diagrams you want to keep. The typefaces are bundled with the app, so no request leaves the page.

## Contributions

Contributions are closed for now: no changes, issues or pull requests are accepted or processed, and issues and pull requests are switched off on this repository. You are free to fork the code under the MIT License. Please report security concerns privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE): free to use, modify and distribute, including commercially.

---

EasyFlowy is free and open source. Maintained by [Maroun Systems](https://www.marounsystems.com).
