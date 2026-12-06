import { MODES, MODE_KEYS, PALETTES, PATHS, ROUTES, SHAPES, shapeDef, type Lang, type ModeKey, type RouteKind } from "./catalog";
import { translate, type StringKey } from "./strings";
import { cloneDiagram, newId, normalizeDiagram, type Arrow, type Diagram, type DiagramEdge, type DiagramNode, type Side } from "./model";

export type Selection = { kind: "node" | "edge"; id: string } | null;

export type EditorOptions = {
  diagram: Diagram;
  language?: Lang;
  /* Show the diagram's name in the diagram settings (a host that keeps the
     name in its own form turns this off). */
  editName?: boolean;
  onChange?: (diagram: Diagram) => void;
  onSelect?: (selection: Selection) => void;
  /* A line the host shows under a shape it has linked through `ref`. */
  describeNode?: (node: DiagramNode) => string | null;
};

export type EditorHandle = {
  getDiagram(): Diagram;
  setDiagram(diagram: Diagram, options?: { keepView?: boolean; resetHistory?: boolean }): void;
  setLanguage(language: Lang): void;
  select(selection: Selection): void;
  fit(): void;
  destroy(): void;
};

type Rect = { x: number; y: number; w: number; h: number };
type Point = [number, number];
type Drag =
  | { mode: "pan"; sx: number; sy: number; vx: number; vy: number; moved: boolean }
  | { mode: "move"; id: string; dx: number; dy: number; kids: { id: string; ox: number; oy: number }[]; moved: boolean; before: string }
  | { mode: "resize"; id: string; moved: boolean; before: string }
  | { mode: "connect"; from: string; side: Side };

const GRID = 8;
const SVGNS = "http://www.w3.org/2000/svg";
const NORM: Record<Side, Point> = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
const snap = (v: number) => Math.round(v / GRID) * GRID;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Record<string, string> | null, text?: string | null) {
  const x = document.createElement(tag);
  if (attrs)
    for (const k of Object.keys(attrs)) {
      if (k === "class") x.className = attrs[k]!;
      else x.setAttribute(k, attrs[k]!);
    }
  if (text != null) x.textContent = text;
  return x;
}

let instances = 0;

export function createEditor(root: HTMLElement, options: EditorOptions): EditorHandle {
  const instance = ++instances;
  let lang: Lang = options.language ?? "en";
  const editName = options.editName ?? true;
  const t = (key: StringKey, params?: Record<string, string | number>) => translate(lang, key, params);

  let state: Diagram = normalizeDiagram(options.diagram);
  let view = { x: 40, y: 40, k: 1 };
  let sel: Selection = null;
  let undoStack: string[] = [];
  let redoStack: string[] = [];
  let drag: Drag | null = null;
  let pickFrom: string | null = null;
  let editingCommitted = false;
  let lastTarget: HTMLElement | null = null;
  const nodeEls = new Map<string, HTMLElement>();

  /* ---------- skeleton ---------- */
  const shell = el("div", { class: "easyflowy" });
  const arrow = `ef-arr-${instance}`;
  const arrowSel = `ef-arrs-${instance}`;
  shell.innerHTML = `
    <div class="ef-toolbar" role="toolbar">
      <span class="ef-mode"></span><span class="ef-sep"></span>
      <button class="ef-btn" type="button" data-act="undo"></button>
      <button class="ef-btn" type="button" data-act="redo"></button>
      <button class="ef-btn ef-danger" type="button" data-act="delete"></button>
      <span class="ef-sep"></span>
      <button class="ef-btn" type="button" data-act="zoom-out">−</button>
      <span class="ef-zoom">100%</span>
      <button class="ef-btn" type="button" data-act="zoom-in">+</button>
      <button class="ef-btn" type="button" data-act="fit"></button>
    </div>
    <nav class="ef-palette"></nav>
    <div class="ef-viewport" tabindex="0">
      <div class="ef-world">
        <div class="ef-cont-layer"></div>
        <svg class="ef-edges" xmlns="${SVGNS}">
          <defs>
            <marker id="${arrow}" class="ef-mk" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z"/></marker>
            <marker id="${arrowSel}" class="ef-mk ef-mk-sel" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z"/></marker>
          </defs>
          <g class="ef-edge-layer"></g>
          <path class="ef-temp" d="" style="display:none"/>
        </svg>
        <div class="ef-node-layer"></div>
      </div>
      <div class="ef-empty" hidden><div><strong></strong><span></span></div></div>
      <div class="ef-pickbar" hidden><span></span><button type="button"></button></div>
      <div class="ef-hint"></div>
    </div>
    <aside class="ef-inspector"></aside>`;
  root.append(shell);
  const q = <T extends Element>(s: string) => shell.querySelector(s) as T;
  const toolbar = q<HTMLElement>(".ef-toolbar");
  const pal = q<HTMLElement>(".ef-palette");
  const vp = q<HTMLElement>(".ef-viewport");
  const world = q<HTMLElement>(".ef-world");
  const contLayer = q<HTMLElement>(".ef-cont-layer");
  const nodeLayer = q<HTMLElement>(".ef-node-layer");
  const edgeLayer = q<SVGGElement>(".ef-edge-layer");
  const temp = q<SVGPathElement>(".ef-temp");
  const empty = q<HTMLElement>(".ef-empty");
  const pickbar = q<HTMLElement>(".ef-pickbar");
  const insp = q<HTMLElement>(".ef-inspector");
  const btn = (act: string) => q<HTMLButtonElement>(`[data-act="${act}"]`);

  const nodeById = (id: string) => state.nodes.find((n) => n.id === id);
  const edgeById = (id: string) => state.edges.find((e) => e.id === id);
  const mode = (): ModeKey => state.mode;
  const name = (n: DiagramNode) => n.label || shapeDef(n.shape).name[lang];

  /* ---------- change + history ---------- */
  function emitChange() {
    options.onChange?.(cloneDiagram(state));
  }
  function commit() {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 100) undoStack.shift();
    redoStack = [];
    updateButtons();
  }
  function restore(snapshot: string) {
    state = normalizeDiagram(JSON.parse(snapshot));
    fixSel();
    renderAll();
    emitChange();
  }
  function undo() {
    const prev = undoStack.pop();
    if (prev === undefined) return;
    redoStack.push(JSON.stringify(state));
    restore(prev);
  }
  function redo() {
    const next = redoStack.pop();
    if (next === undefined) return;
    undoStack.push(JSON.stringify(state));
    restore(next);
  }
  function fixSel() {
    if (sel && !(sel.kind === "node" ? nodeById(sel.id) : edgeById(sel.id))) setSel(null);
  }
  function setSel(next: Selection) {
    const changed = JSON.stringify(next) !== JSON.stringify(sel);
    sel = next;
    if (changed) options.onSelect?.(sel);
  }
  function updateButtons() {
    btn("undo").disabled = !undoStack.length;
    btn("redo").disabled = !redoStack.length;
    btn("delete").disabled = !sel;
  }

  /* ---------- view ---------- */
  function applyView() {
    world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`;
    world.style.setProperty("--ef-inv", String(Math.max(1, 1 / view.k)));
    vp.style.backgroundSize = `${24 * view.k}px ${24 * view.k}px`;
    vp.style.backgroundPosition = `${view.x}px ${view.y}px`;
    q<HTMLElement>(".ef-zoom").textContent = Math.round(view.k * 100) + "%";
  }
  function toWorld(cx: number, cy: number) {
    const r = vp.getBoundingClientRect();
    return { x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k };
  }
  function zoomAt(f: number, cx: number, cy: number) {
    const r = vp.getBoundingClientRect();
    const px = cx - r.left;
    const py = cy - r.top;
    const k = Math.min(2.5, Math.max(0.15, view.k * f));
    view.x = px - (px - view.x) * (k / view.k);
    view.y = py - (py - view.y) * (k / view.k);
    view.k = k;
    applyView();
  }
  function zoomCenter(f: number) {
    const r = vp.getBoundingClientRect();
    zoomAt(f, r.left + r.width / 2, r.top + r.height / 2);
  }
  function fit() {
    if (!state.nodes.length) {
      view = { x: 60, y: 60, k: 1 };
      applyView();
      return;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of state.nodes) {
      const r = rectOf(n);
      x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h);
    }
    const r = vp.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const pad = 48;
    const k = Math.min(1.2, Math.max(0.15, Math.min((r.width - pad * 2) / (x1 - x0 || 1), (r.height - pad * 2) / (y1 - y0 || 1))));
    view = { k, x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: (r.height - (y1 - y0) * k) / 2 - y0 * k };
    applyView();
  }

  /* ---------- render ---------- */
  const nodeH = (n: DiagramNode) => nodeEls.get(n.id)?.offsetHeight || n.h;
  const rectOf = (n: DiagramNode): Rect => ({ x: n.x, y: n.y, w: n.w, h: nodeH(n) });

  function buildNode(n: DiagramNode) {
    const sh = shapeDef(n.shape);
    const node = el("div");
    node.dataset.id = n.id;
    node.dataset.shape = n.shape;
    const isWf = sh.draw.startsWith("wf-");
    node.className = [
      "ef-node",
      "ef-d-" + sh.draw,
      isWf ? "ef-wf" : "",
      sh.container ? "ef-container" : "",
      ...(sh.flags ?? "").split(" ").filter(Boolean).map((f) => "ef-" + f),
    ].filter(Boolean).join(" ");
    node.style.setProperty("--ef-fill", `var(--ef-${sh.tone}-bg)`);
    node.style.setProperty("--ef-stroke", `var(--ef-${sh.tone}-bd)`);
    let html = "";
    const path = PATHS[sh.draw];
    if (path) html += `<svg class="ef-bgsvg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${path}</svg>`;
    if (sh.container) html += '<div class="ef-cap"><span></span></div>';
    html += '<div class="ef-k"></div><div class="ef-t"></div><div class="ef-s"></div>';
    html += (["top", "right", "bottom", "left"] as Side[]).map((s) => `<span class="ef-h" data-side="${s}"></span>`).join("");
    html += '<span class="ef-rz"></span>';
    node.innerHTML = html;
    return node;
  }

  function renderNodes() {
    const seen = new Set<string>();
    for (const n of state.nodes) {
      seen.add(n.id);
      const sh = shapeDef(n.shape);
      let node = nodeEls.get(n.id);
      if (node && node.dataset.shape !== n.shape) {
        node.remove();
        node = undefined;
      }
      if (!node) {
        node = buildNode(n);
        nodeEls.set(n.id, node);
      }
      const layer = sh.container ? contLayer : nodeLayer;
      if (node.parentNode !== layer) layer.appendChild(node);
      node.style.left = n.x + "px";
      node.style.top = n.y + "px";
      node.style.width = n.w + "px";
      if (sh.container || sh.draw === "circle" || sh.draw === "diamond") {
        node.style.height = n.h + "px";
        node.style.minHeight = "";
      } else {
        node.style.minHeight = n.h + "px";
        node.style.height = "";
      }
      const cap = node.querySelector(".ef-cap>span");
      if (cap) cap.textContent = name(n);
      node.querySelector(".ef-t")!.textContent = n.label;
      node.querySelector(".ef-s")!.textContent = n.sub;
      node.querySelector(".ef-k")!.textContent = sh.kicker?.[lang] ?? "";
      node.querySelector(".ef-rz")!.setAttribute("title", t("resize"));
      node.classList.toggle("ef-linked", Boolean(n.ref));
      node.classList.toggle("ef-sel", sel?.kind === "node" && sel.id === n.id);
    }
    for (const [id, node] of nodeEls) {
      if (!seen.has(id)) {
        node.remove();
        nodeEls.delete(id);
      }
    }
    [...contLayer.children]
      .sort((a, b) => (b as HTMLElement).offsetWidth * (b as HTMLElement).offsetHeight - (a as HTMLElement).offsetWidth * (a as HTMLElement).offsetHeight)
      .forEach((c) => contLayer.appendChild(c));
    empty.hidden = state.nodes.length > 0;
  }

  const sidePt = (r: Rect, s: Side): Point =>
    s === "top" ? [r.x + r.w / 2, r.y] : s === "bottom" ? [r.x + r.w / 2, r.y + r.h] : s === "left" ? [r.x, r.y + r.h / 2] : [r.x + r.w, r.y + r.h / 2];
  function nearestSide(r: Rect, p: { x: number; y: number }): Side {
    const d: [Side, number][] = [
      ["top", Math.abs(p.y - r.y)],
      ["bottom", Math.abs(p.y - r.y - r.h)],
      ["left", Math.abs(p.x - r.x)],
      ["right", Math.abs(p.x - r.x - r.w)],
    ];
    return d.sort((a, b) => a[1] - b[1])[0]![0];
  }
  function dropSide(under: Element | null, target: HTMLElement, p: { x: number; y: number }): Side {
    const h = under?.closest<HTMLElement>(".ef-h");
    if (h && target.contains(h)) return h.dataset.side as Side;
    return nearestSide(rectOf(nodeById(target.dataset.id!)!), p);
  }
  function pickSides(a: Rect, b: Rect): [Side, Side] {
    const hg = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
    const vg = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    if (vg >= hg) return b.y + b.h / 2 >= a.y + a.h / 2 ? ["bottom", "top"] : ["top", "bottom"];
    return b.x + b.w / 2 >= a.x + a.w / 2 ? ["right", "left"] : ["left", "right"];
  }
  function polyMid(pts: Point[]): Point {
    let total = 0;
    const seg: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
      seg.push(l);
      total += l;
    }
    let half = total / 2;
    for (let i = 1; i < pts.length; i++) {
      const l = seg[i - 1]!;
      if (half <= l) {
        const f = l ? half / l : 0;
        return [pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * f, pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * f];
      }
      half -= l;
    }
    return pts[pts.length - 1]!;
  }
  function route(kind: RouteKind, p1: Point, s1: Side, p2: Point, s2: Side | null): { d: string; mid: Point } {
    if (kind === "straight") return { d: `M${p1[0]},${p1[1]} L${p2[0]},${p2[1]}`, mid: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2] };
    if (kind === "elbow") {
      const g = 20;
      const a: Point = [p1[0] + NORM[s1][0] * g, p1[1] + NORM[s1][1] * g];
      const b: Point = s2 ? [p2[0] + NORM[s2][0] * g, p2[1] + NORM[s2][1] * g] : p2;
      const h1 = s1 === "left" || s1 === "right";
      const h2 = s2 ? s2 === "left" || s2 === "right" : !h1;
      const pts: Point[] = [p1, a];
      if (h1 && h2) {
        const mx = (a[0] + b[0]) / 2;
        pts.push([mx, a[1]], [mx, b[1]]);
      } else if (!h1 && !h2) {
        const my = (a[1] + b[1]) / 2;
        pts.push([a[0], my], [b[0], my]);
      } else if (h1) pts.push([b[0], a[1]]);
      else pts.push([a[0], b[1]]);
      pts.push(b);
      if (s2) pts.push(p2);
      const qpts = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1]![0] || p[1] !== pts[i - 1]![1]);
      return { d: "M" + qpts.map((p) => p[0] + "," + p[1]).join(" L"), mid: polyMid(qpts) };
    }
    const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const off = s2 && s1 === s2 ? Math.min(50, 24 + d * 0.08) : Math.max(30, Math.min(160, d * 0.4));
    const c1: Point = [p1[0] + NORM[s1][0] * off, p1[1] + NORM[s1][1] * off];
    const c2: Point = s2 ? [p2[0] + NORM[s2][0] * off, p2[1] + NORM[s2][1] * off] : p2;
    return {
      d: `M${p1[0]},${p1[1]} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`,
      mid: [(p1[0] + 3 * c1[0] + 3 * c2[0] + p2[0]) / 8, (p1[1] + 3 * c1[1] + 3 * c2[1] + p2[1]) / 8],
    };
  }
  const defaultRoute = (): RouteKind => state.route ?? MODES[mode()].route;
  const edgeRoute = (e: Partial<DiagramEdge>): RouteKind => e.route ?? defaultRoute();

  function renderEdges() {
    edgeLayer.textContent = "";
    for (const e of state.edges) {
      const a = nodeById(e.from);
      const b = nodeById(e.to);
      if (!a || !b) continue;
      const ra = rectOf(a);
      const rb = rectOf(b);
      let [sa, sb] = pickSides(ra, rb);
      if (e.fromSide) sa = e.fromSide;
      if (e.toSide) sb = e.toSide;
      const c = route(edgeRoute(e), sidePt(ra, sa), sa, sidePt(rb, sb), sb);
      const g = document.createElementNS(SVGNS, "g");
      g.dataset.id = e.id;
      const isSel = sel?.kind === "edge" && sel.id === e.id;
      if (isSel) g.classList.add("ef-sel");
      const hit = document.createElementNS(SVGNS, "path");
      hit.setAttribute("d", c.d);
      hit.setAttribute("class", "ef-hit");
      hit.dataset.edge = e.id;
      const ln = document.createElementNS(SVGNS, "path");
      ln.setAttribute("d", c.d);
      ln.setAttribute("class", "ef-ln" + (e.dashed ? " ef-dash" : ""));
      const m = `url(#${isSel ? arrowSel : arrow})`;
      const ar: Arrow = e.arrow ?? "end";
      if (ar !== "none") ln.setAttribute("marker-end", m);
      if (ar === "both") ln.setAttribute("marker-start", m);
      g.append(hit, ln);
      if (e.label) {
        const tx = document.createElementNS(SVGNS, "text");
        tx.setAttribute("class", "ef-lbl");
        tx.setAttribute("x", String(c.mid[0]));
        tx.setAttribute("y", String(c.mid[1] + 4));
        tx.setAttribute("text-anchor", "middle");
        tx.textContent = e.label;
        g.append(tx);
      }
      edgeLayer.append(g);
    }
  }

  function renderChrome() {
    q<HTMLElement>(".ef-mode").textContent = MODES[mode()].name[lang];
    const set = (act: string, label: string, title?: string) => {
      const b = btn(act);
      if (label) b.textContent = label;
      b.title = title ?? label;
      b.setAttribute("aria-label", title ?? label);
    };
    set("undo", t("undo"), t("undoTitle"));
    set("redo", t("redo"), t("redoTitle"));
    set("delete", t("remove"), t("removeTitle"));
    set("zoom-out", "", t("zoomOut"));
    set("zoom-in", "", t("zoomIn"));
    set("fit", t("fit"));
    empty.querySelector("strong")!.textContent = t("emptyTitle");
    empty.querySelector("span")!.textContent = t("emptyBody");
    q<HTMLElement>(".ef-hint").textContent = t("hint");
    pickbar.querySelector("button")!.textContent = t("cancel");
  }
  function renderAll() {
    renderNodes();
    renderEdges();
    renderInspector();
    updateButtons();
  }

  /* ---------- palette ---------- */
  function icon(key: string) {
    const sh = shapeDef(key);
    const f = `var(--ef-${sh.tone}-bg)`;
    const s = `var(--ef-${sh.tone}-bd)`;
    const st = `fill:${f};stroke:${s};stroke-width:1.5`;
    const d = sh.draw;
    const path = PATHS[d];
    if (path && !d.startsWith("wf-"))
      return `<svg viewBox="-2 -2 104 104" preserveAspectRatio="none"><g style="${st}">${path.replace('class="ef-nofill"', 'style="fill:none"')}</g></svg>`;
    if (d === "circle") return `<svg viewBox="0 0 30 22"><circle cx="15" cy="11" r="10" style="${st}"/></svg>`;
    if (d === "lane")
      return `<svg viewBox="0 0 30 22"><rect x="1" y="2" width="28" height="18" style="fill:var(--ef-lane-bg);stroke:var(--ef-white-bd);stroke-width:1.5"/><rect x="1" y="2" width="6" height="18" style="fill:var(--ef-grey-bg);stroke:var(--ef-white-bd);stroke-width:1.5"/></svg>`;
    if (d === "boundary") return `<svg viewBox="0 0 30 22"><rect x="1" y="2" width="28" height="18" rx="4" style="fill:none;stroke:${s};stroke-width:1.5;stroke-dasharray:3 2"/></svg>`;
    if (d === "frame") return `<svg viewBox="0 0 30 22"><rect x="8" y="1" width="14" height="20" rx="3" style="fill:var(--ef-white-bg);stroke:var(--ef-wf-ink);stroke-width:1.5"/></svg>`;
    if (d.startsWith("wf-")) {
      const m: Record<string, string> = {
        "wf-header": '<rect x="1" y="6" width="28" height="10" style="fill:var(--ef-wf-fill);stroke:none"/>',
        "wf-heading": '<rect x="2" y="7" width="20" height="5" style="fill:var(--ef-wf-ink)"/>',
        "wf-text": '<path d="M2,6H28M2,11H28M2,16H18" style="stroke:var(--ef-muted);stroke-width:1.5"/>',
        "wf-button": '<rect x="4" y="6" width="22" height="10" rx="3" style="fill:var(--ef-wf-ink)"/>',
        "wf-input": '<rect x="1" y="6" width="28" height="10" rx="2" style="fill:var(--ef-white-bg);stroke:var(--ef-wf-ink);stroke-width:1.3"/>',
        "wf-image":
          '<rect x="2" y="2" width="26" height="18" style="fill:var(--ef-wf-fill);stroke:var(--ef-wf-ink);stroke-width:1.2"/><path d="M2,2L28,20M28,2L2,20" style="stroke:var(--ef-muted);stroke-width:1"/>',
        "wf-card": '<rect x="2" y="3" width="26" height="16" rx="3" style="fill:var(--ef-white-bg);stroke:var(--ef-rule);stroke-width:1.5"/>',
        "wf-list": '<path d="M2,8H28M2,15H28" style="stroke:var(--ef-wf-ink);stroke-width:1.3"/>',
        "wf-tabs": '<rect x="1" y="6" width="28" height="10" style="fill:var(--ef-wf-fill)"/><path d="M10,6V16M20,6V16" style="stroke:var(--ef-muted);stroke-width:1"/>',
        "wf-check":
          '<rect x="3" y="6" width="9" height="9" rx="1.5" style="fill:none;stroke:var(--ef-wf-ink);stroke-width:1.4"/><path d="M15,11H28" style="stroke:var(--ef-muted);stroke-width:1.5"/>',
      };
      return `<svg viewBox="0 0 30 22">${m[d] ?? ""}</svg>`;
    }
    const r = d === "pill" ? 11 : d === "round" ? 6 : 2;
    const dash = (sh.flags ?? "").includes("dashed") ? ";stroke-dasharray:3 2" : "";
    return `<svg viewBox="0 0 30 22"><rect x="1" y="3" width="28" height="16" rx="${Math.min(r, 8)}" style="${st}${dash}"/></svg>`;
  }
  function renderPalette() {
    pal.textContent = "";
    pal.append(el("h3", { class: "ef-pal-title" }, t("shapes", { mode: MODES[mode()].name[lang] })));
    for (const key of PALETTES[mode()]) {
      const b = el("button", { type: "button", class: "ef-pal-item" });
      b.dataset.shape = key;
      b.innerHTML = icon(key);
      b.append(el("span", null, SHAPES[key]!.name[lang]));
      pal.append(b);
    }
    pal.append(el("p", { class: "ef-pal-tip" }, t("paletteTip")));
  }
  let palDrag: { key: string; sx: number; sy: number; ghost: HTMLElement | null } | null = null;
  /* A shape clicked in the panel lands in the middle of the view, or below it
     on the first spot no other shape covers. */
  const dropCenter = (key: string) => {
    const r = vp.getBoundingClientRect();
    const p = toWorld(r.left + r.width / 2, r.top + r.height / 2);
    const sh = shapeDef(key);
    const gap = 24;
    const covered = (cy: number) => {
      const x = snap(p.x - sh.w / 2);
      const y = snap(cy - sh.h / 2);
      return state.nodes.some((n) => {
        if (shapeDef(n.shape).container) return false;
        const o = rectOf(n);
        return x < o.x + o.w + gap && x + sh.w + gap > o.x && y < o.y + o.h + gap && y + sh.h + gap > o.y;
      });
    };
    let cy = p.y;
    for (let i = 0; i < 60 && covered(cy); i++) cy += GRID * 5;
    addNode(key, p.x, cy, true);
  };
  pal.addEventListener("pointerdown", (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>(".ef-pal-item");
    if (!b || ev.button !== 0) return;
    palDrag = { key: b.dataset.shape!, sx: ev.clientX, sy: ev.clientY, ghost: null };
    b.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  });
  pal.addEventListener("pointermove", (ev) => {
    if (!palDrag) return;
    if (!palDrag.ghost && Math.hypot(ev.clientX - palDrag.sx, ev.clientY - palDrag.sy) > 5) {
      const g = el("div", { class: "ef-ghost" }, SHAPES[palDrag.key]!.name[lang]);
      document.body.append(g);
      palDrag.ghost = g;
    }
    if (palDrag.ghost) {
      palDrag.ghost.style.left = ev.clientX + "px";
      palDrag.ghost.style.top = ev.clientY + "px";
    }
  });
  function endPal(ev: PointerEvent) {
    if (!palDrag) return;
    const d = palDrag;
    palDrag = null;
    d.ghost?.remove();
    if (ev.type === "pointercancel") return;
    if (!d.ghost) return dropCenter(d.key);
    const r = vp.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
    const p = toWorld(ev.clientX, ev.clientY);
    addNode(d.key, p.x, p.y, true);
  }
  pal.addEventListener("pointerup", endPal);
  pal.addEventListener("pointercancel", endPal);
  pal.addEventListener("keydown", (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>(".ef-pal-item");
    if (b && (ev.key === "Enter" || ev.key === " ")) {
      ev.preventDefault();
      dropCenter(b.dataset.shape!);
    }
  });

  /* ---------- inspector ---------- */
  function field(label: string, input: HTMLElement) {
    const f = el("div", { class: "ef-field" });
    const id = `ef-${instance}-${Math.random().toString(36).slice(2, 8)}`;
    if (!input.id) input.id = id;
    f.append(el("label", { for: input.id }, label), input);
    return f;
  }
  function selectOf(opts: [string, string][], val: string) {
    const s = el("select");
    for (const [v, l] of opts) {
      const o = el("option", { value: v }, l);
      if (val === v) o.selected = true;
      s.append(o);
    }
    return s;
  }
  function bindEdit(input: HTMLInputElement | HTMLTextAreaElement, apply: (v: string) => void, role: string) {
    input.dataset.role = role;
    input.addEventListener("focus", () => {
      editingCommitted = false;
    });
    input.addEventListener("input", () => {
      if (!editingCommitted) {
        commit();
        editingCommitted = true;
      }
      apply(input.value);
      renderNodes();
      renderEdges();
      emitChange();
    });
  }
  const focusRole = (role: string) => {
    const f = insp.querySelector<HTMLInputElement>(`[data-role="${role}"]`);
    if (f) {
      f.focus();
      f.select?.();
    }
  };

  /* Rebuilding the inspector keeps the field being typed in, with its caret,
     when the same field comes back (a host may answer a change with a new diagram). */
  function renderInspector() {
    const active = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
    const keep = active && insp.contains(active) && active.dataset.role ? { role: active.dataset.role, start: active.selectionStart, end: active.selectionEnd } : null;
    buildInspector();
    if (!keep) return;
    const again = insp.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-role="${keep.role}"]`);
    if (!again) return;
    again.focus();
    if (keep.start != null && keep.end != null) again.setSelectionRange(keep.start, keep.end);
  }

  function buildInspector() {
    insp.textContent = "";
    if (sel?.kind === "node") {
      const n = nodeById(sel.id);
      if (!n) {
        setSel(null);
        return buildInspector();
      }
      const sh = shapeDef(n.shape);
      insp.append(el("h2", null, sh.name[lang]));
      const linked = n.ref ? options.describeNode?.(n) : null;
      if (linked) insp.append(el("p", { class: "ef-ref" }, linked));
      const label = el("input", { type: "text", maxlength: "200" });
      label.value = n.label;
      bindEdit(label, (v) => (n.label = v), "label");
      const sub = el("textarea", { rows: "2", maxlength: "2000" });
      sub.value = n.sub;
      bindEdit(sub, (v) => (n.sub = v), "sub");
      const shSel = el("select");
      for (const mk of MODE_KEYS) {
        const og = el("optgroup", { label: MODES[mk].name[lang] });
        for (const k of PALETTES[mk]) {
          const o = el("option", { value: k }, SHAPES[k]!.name[lang]);
          if (n.shape === k) o.selected = true;
          og.append(o);
        }
        shSel.append(og);
      }
      shSel.addEventListener("change", () => {
        commit();
        n.shape = shSel.value;
        renderAll();
        emitChange();
      });
      const w = el("input", { type: "number", min: "24", step: "8" });
      w.value = String(n.w);
      const h = el("input", { type: "number", min: "24", step: "8" });
      h.value = String(n.h);
      const setSize = () => {
        commit();
        n.w = Math.max(24, snap(Number(w.value) || sh.w));
        n.h = Math.max(24, snap(Number(h.value) || sh.h));
        renderNodes();
        renderEdges();
        emitChange();
      };
      w.addEventListener("change", setSize);
      h.addEventListener("change", setSize);
      const size = el("div", { class: "ef-two" });
      size.append(field(t("width"), w), field(t("height"), h));
      insp.append(field(sh.container ? t("title") : t("text"), label), field(t("details"), sub), field(t("shape"), shSel), size);
      if (!sh.container) {
        const conns = state.edges.filter((e) => e.from === n.id || e.to === n.id);
        const box = el("div", { class: "ef-field" });
        box.append(el("label", null, t("connections", { count: conns.length })));
        const list = el("div", { class: "ef-conns" });
        if (!conns.length) list.append(el("p", null, t("noConnections")));
        for (const e of conns) {
          const other = nodeById(e.from === n.id ? e.to : e.from);
          const row = el("div", { class: "ef-conn" });
          row.append(el("span", null, (e.from === n.id ? "→ " : "← ") + (other ? name(other) : "?") + (e.label ? ` (${e.label})` : "")));
          const b = el("button", { type: "button", title: t("disconnectTitle") }, t("disconnect"));
          b.addEventListener("click", () => {
            commit();
            state.edges = state.edges.filter((x) => x.id !== e.id);
            renderAll();
            emitChange();
          });
          row.append(b);
          list.append(row);
        }
        box.append(list);
        insp.append(box);
        const cb = el("button", { class: "ef-btn ef-primary", type: "button" }, t("connectTo"));
        cb.addEventListener("click", () => startPick(n.id));
        insp.append(cb);
      } else insp.append(el("p", null, t("containerNote")));
      const r = el("div", { class: "ef-row" });
      const dup = el("button", { class: "ef-btn", type: "button" }, t("duplicate"));
      dup.addEventListener("click", duplicate);
      const del = el("button", { class: "ef-btn ef-danger", type: "button" }, t("remove"));
      del.addEventListener("click", deleteSel);
      r.append(dup, del);
      insp.append(r);
      return;
    }
    if (sel?.kind === "edge") {
      const e = edgeById(sel.id);
      if (!e) {
        setSel(null);
        return buildInspector();
      }
      const a = nodeById(e.from);
      const b = nodeById(e.to);
      insp.append(el("h2", null, t("connection")), el("p", null, `${a ? name(a) : "?"} → ${b ? name(b) : "?"}`));
      const lab = el("input", { type: "text", maxlength: "200", placeholder: t("labelPlaceholder") });
      lab.value = e.label;
      bindEdit(lab, (v) => (e.label = v), "edge-label");
      const routeName = (k: RouteKind) => ROUTES.find((x) => x[0] === k)![1][lang];
      const rt = selectOf([["", t("diagramDefault", { route: routeName(defaultRoute()) })], ...ROUTES.map(([k, l]) => [k, l[lang]] as [string, string])], e.route ?? "");
      rt.addEventListener("change", () => {
        commit();
        if (rt.value) e.route = rt.value as RouteKind;
        else delete e.route;
        renderEdges();
        emitChange();
      });
      const ar = selectOf([["end", t("arrowEnd")], ["both", t("arrowBoth")], ["none", t("arrowNone")]], e.arrow ?? "end");
      ar.addEventListener("change", () => {
        commit();
        if (ar.value === "end") delete e.arrow;
        else e.arrow = ar.value as Arrow;
        renderEdges();
        emitChange();
      });
      const st = selectOf([["solid", t("solid")], ["dashed", t("dashed")]], e.dashed ? "dashed" : "solid");
      st.addEventListener("change", () => {
        commit();
        e.dashed = st.value === "dashed";
        renderEdges();
        emitChange();
      });
      const sides: [string, string][] = [["", t("automatic")], ["top", t("top")], ["right", t("right")], ["bottom", t("bottom")], ["left", t("left")]];
      const mk = (key: "fromSide" | "toSide") => {
        const sx = selectOf(sides, e[key] ?? "");
        sx.addEventListener("change", () => {
          commit();
          if (sx.value) e[key] = sx.value as Side;
          else delete e[key];
          renderEdges();
          emitChange();
        });
        return sx;
      };
      const sideRow = el("div", { class: "ef-two" });
      sideRow.append(field(t("leaves"), mk("fromSide")), field(t("arrives"), mk("toSide")));
      const look = el("div", { class: "ef-two" });
      look.append(field(t("line"), rt), field(t("style"), st));
      insp.append(field(t("label"), lab), look, field(t("arrows"), ar), sideRow);
      const r = el("div", { class: "ef-row" });
      const rev = el("button", { class: "ef-btn", type: "button" }, t("reverse"));
      rev.addEventListener("click", () => {
        commit();
        [e.from, e.to] = [e.to, e.from];
        const fs = e.fromSide;
        const ts = e.toSide;
        delete e.fromSide;
        delete e.toSide;
        if (ts) e.fromSide = ts;
        if (fs) e.toSide = fs;
        renderAll();
        emitChange();
      });
      const del = el("button", { class: "ef-btn ef-danger", type: "button" }, t("disconnect"));
      del.addEventListener("click", deleteSel);
      r.append(rev, del);
      insp.append(r);
      return;
    }
    insp.append(el("h2", null, t("diagram")));
    if (editName) {
      const nm = el("input", { type: "text", maxlength: "160" });
      nm.value = state.name;
      nm.addEventListener("input", () => {
        state.name = nm.value;
        emitChange();
      });
      insp.append(field(t("name"), nm));
    }
    const md = selectOf(MODE_KEYS.map((k) => [k, MODES[k].name[lang]]), mode());
    md.addEventListener("change", () => {
      commit();
      state.mode = md.value as ModeKey;
      delete state.route;
      renderPalette();
      renderChrome();
      renderAll();
      emitChange();
    });
    const rt = selectOf(ROUTES.map(([k, l]) => [k, l[lang]]), defaultRoute());
    rt.addEventListener("change", () => {
      commit();
      state.route = rt.value as RouteKind;
      renderEdges();
      emitChange();
    });
    insp.append(field(t("type"), md), field(t("defaultLine"), rt), el("p", null, t("help")));
    insp.append(el("div", { class: "ef-counts" }, t("counts", { nodes: state.nodes.length, edges: state.edges.length })));
  }

  /* ---------- actions ---------- */
  function startPick(id: string) {
    const n = nodeById(id);
    if (!n) return;
    pickFrom = id;
    vp.classList.add("ef-picking");
    pickbar.querySelector("span")!.textContent = t("pick", { name: name(n) });
    pickbar.hidden = false;
  }
  function endPick() {
    pickFrom = null;
    vp.classList.remove("ef-picking");
    pickbar.hidden = true;
  }
  function connect(from: string, to: string, fromSide?: Side, toSide?: Side) {
    if (!from || !to || from === to) return false;
    const existing = state.edges.find((e) => e.from === from && e.to === to);
    if (existing) {
      select({ kind: "edge", id: existing.id });
      return false;
    }
    commit();
    const e: DiagramEdge = { id: newId("c"), from, to, label: "", dashed: false };
    if (fromSide) e.fromSide = fromSide;
    if (toSide) e.toSide = toSide;
    state.edges.push(e);
    setSel({ kind: "edge", id: e.id });
    renderAll();
    emitChange();
    focusRole("edge-label");
    return true;
  }
  function addNode(key: string, cx: number, cy: number, focus: boolean) {
    const sh = shapeDef(key);
    commit();
    const n: DiagramNode = {
      id: newId("n"),
      shape: key,
      x: snap(cx - sh.w / 2),
      y: snap(cy - sh.h / 2),
      w: sh.w,
      h: sh.h,
      label: key === "proc.connector" ? "A" : sh.name[lang],
      sub: "",
    };
    state.nodes.push(n);
    setSel({ kind: "node", id: n.id });
    renderAll();
    emitChange();
    if (focus) focusRole("label");
  }
  function duplicate() {
    if (sel?.kind !== "node") return;
    const n = nodeById(sel.id);
    if (!n) return;
    commit();
    const c: DiagramNode = { ...n, id: newId("n"), x: n.x + 24, y: n.y + 24 };
    delete c.ref;
    state.nodes.push(c);
    setSel({ kind: "node", id: c.id });
    renderAll();
    emitChange();
  }
  function deleteSel() {
    if (!sel) return;
    commit();
    if (sel.kind === "node") {
      const id = sel.id;
      state.nodes = state.nodes.filter((n) => n.id !== id);
      state.edges = state.edges.filter((e) => e.from !== id && e.to !== id);
    } else {
      const id = sel.id;
      state.edges = state.edges.filter((e) => e.id !== id);
    }
    setSel(null);
    renderAll();
    emitChange();
  }
  function select(s: Selection) {
    setSel(s);
    renderNodes();
    renderEdges();
    renderInspector();
    updateButtons();
  }
  const inside = (r: Rect, c: Rect) => r.x >= c.x && r.y >= c.y && r.x + r.w <= c.x + c.w && r.y + r.h <= c.y + c.h;

  /* ---------- pointer ---------- */
  function onPointerDown(ev: PointerEvent) {
    const target = ev.target as Element;
    if (ev.button !== 0 || target.closest(".ef-pickbar")) return;
    vp.focus({ preventScroll: true });
    const h = target.closest<HTMLElement>(".ef-h");
    const rz = target.closest(".ef-rz");
    const nEl = target.closest<HTMLElement>(".ef-node");
    const hit = target.closest<SVGElement>("[data-edge]");
    if (pickFrom) {
      if (nEl && nEl.dataset.id !== pickFrom) {
        const f = pickFrom;
        endPick();
        connect(f, nEl.dataset.id!);
      } else if (!nEl) endPick();
      ev.preventDefault();
      return;
    }
    const n = nEl ? nodeById(nEl.dataset.id!) : undefined;
    if (rz && n) {
      drag = { mode: "resize", id: n.id, before: JSON.stringify(state), moved: false };
      select({ kind: "node", id: n.id });
      vp.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      return;
    }
    if (h && n) {
      drag = { mode: "connect", from: n.id, side: h.dataset.side as Side };
      vp.classList.add("ef-connecting");
      temp.style.display = "";
      select({ kind: "node", id: n.id });
      vp.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      return;
    }
    if (n && ev.shiftKey && !shapeDef(n.shape).container) {
      const p = toWorld(ev.clientX, ev.clientY);
      drag = { mode: "connect", from: n.id, side: nearestSide(rectOf(n), p) };
      vp.classList.add("ef-connecting");
      temp.style.display = "";
      select({ kind: "node", id: n.id });
      vp.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      return;
    }
    if (n) {
      const p = toWorld(ev.clientX, ev.clientY);
      let kids: { id: string; ox: number; oy: number }[] = [];
      if (shapeDef(n.shape).container) {
        const cr = rectOf(n);
        kids = state.nodes.filter((o) => o.id !== n.id && inside(rectOf(o), cr)).map((o) => ({ id: o.id, ox: o.x - n.x, oy: o.y - n.y }));
      }
      drag = { mode: "move", id: n.id, dx: p.x - n.x, dy: p.y - n.y, kids, moved: false, before: JSON.stringify(state) };
      select({ kind: "node", id: n.id });
      vp.setPointerCapture(ev.pointerId);
      return;
    }
    if (hit) {
      select({ kind: "edge", id: hit.dataset.edge! });
      return;
    }
    drag = { mode: "pan", sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y, moved: false };
    vp.classList.add("ef-panning");
    vp.setPointerCapture(ev.pointerId);
  }
  function onPointerMove(ev: PointerEvent) {
    if (!drag) return;
    if (drag.mode === "pan") {
      const dx = ev.clientX - drag.sx;
      const dy = ev.clientY - drag.sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      view.x = drag.vx + dx;
      view.y = drag.vy + dy;
      applyView();
      return;
    }
    const p = toWorld(ev.clientX, ev.clientY);
    if (drag.mode === "move") {
      const n = nodeById(drag.id);
      if (!n) return;
      const nx = snap(p.x - drag.dx);
      const ny = snap(p.y - drag.dy);
      if (nx !== n.x || ny !== n.y) {
        n.x = nx;
        n.y = ny;
        drag.moved = true;
        for (const k of drag.kids) {
          const o = nodeById(k.id);
          if (o) {
            o.x = nx + k.ox;
            o.y = ny + k.oy;
          }
        }
        renderNodes();
        renderEdges();
      }
      return;
    }
    if (drag.mode === "resize") {
      const n = nodeById(drag.id);
      if (!n) return;
      const nw = Math.max(24, snap(p.x - n.x));
      const nh = Math.max(24, snap(p.y - n.y));
      if (nw !== n.w || nh !== n.h) {
        n.w = nw;
        n.h = nh;
        drag.moved = true;
        renderNodes();
        renderEdges();
      }
      return;
    }
    const a = nodeById(drag.from);
    if (!a) return;
    const p1 = sidePt(rectOf(a), drag.side);
    const rk = defaultRoute();
    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    const tEl = under?.closest<HTMLElement>(".ef-node") ?? null;
    if (lastTarget && lastTarget !== tEl) lastTarget.classList.remove("ef-target");
    if (tEl && tEl.dataset.id !== drag.from && shell.contains(tEl)) {
      tEl.classList.add("ef-target");
      lastTarget = tEl;
      const ts = dropSide(under, tEl, p);
      const rt = rectOf(nodeById(tEl.dataset.id!)!);
      temp.setAttribute("d", route(rk, p1, drag.side, sidePt(rt, ts), ts).d);
    } else {
      lastTarget = null;
      temp.setAttribute("d", route(rk, p1, drag.side, [p.x, p.y], null).d);
    }
  }
  function onPointerUp(ev: PointerEvent) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.mode === "pan") {
      vp.classList.remove("ef-panning");
      if (!d.moved) select(null);
      return;
    }
    if (d.mode === "move" || d.mode === "resize") {
      if (d.moved) {
        undoStack.push(d.before);
        if (undoStack.length > 100) undoStack.shift();
        redoStack = [];
        renderInspector();
        updateButtons();
        emitChange();
      }
      return;
    }
    vp.classList.remove("ef-connecting");
    temp.style.display = "none";
    lastTarget?.classList.remove("ef-target");
    lastTarget = null;
    if (ev.type === "pointercancel") return;
    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    const tEl = under?.closest<HTMLElement>(".ef-node");
    if (tEl && tEl.dataset.id !== d.from && shell.contains(tEl)) {
      const p = toWorld(ev.clientX, ev.clientY);
      connect(d.from, tEl.dataset.id!, d.side, dropSide(under, tEl, p));
    }
  }
  function onDblClick(ev: MouseEvent) {
    const target = ev.target as Element;
    if (target.closest(".ef-node")) return focusRole("label");
    if (target.closest("[data-edge]")) return focusRole("edge-label");
    const p = toWorld(ev.clientX, ev.clientY);
    const first = PALETTES[mode()].find((k) => !SHAPES[k]!.container) ?? "note";
    addNode(first, p.x, p.y, true);
  }
  function onWheel(ev: WheelEvent) {
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey || (Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) && !ev.shiftKey && ev.deltaMode === 0 && Math.abs(ev.deltaY) > 40))
      zoomAt(Math.exp(-ev.deltaY * 0.0015), ev.clientX, ev.clientY);
    else {
      view.x -= ev.deltaX;
      view.y -= ev.deltaY;
      applyView();
    }
  }
  /* Keys the editor acts on stay inside it, so a host's own shortcuts (a
     dialog that closes on Escape, for one) do not fire as well. */
  function onKeyDown(ev: KeyboardEvent) {
    const handled = handleKey(ev);
    if (handled) ev.stopPropagation();
  }
  function handleKey(ev: KeyboardEvent): boolean {
    const active = document.activeElement;
    const inField = Boolean(active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));
    const mod = ev.ctrlKey || ev.metaKey;
    const key = ev.key.toLowerCase();
    if (mod && key === "z" && !inField) {
      ev.preventDefault();
      if (ev.shiftKey) redo();
      else undo();
      return true;
    }
    if (mod && key === "y" && !inField) {
      ev.preventDefault();
      redo();
      return true;
    }
    if (inField) {
      if (ev.key !== "Escape") return false;
      (active as HTMLElement).blur();
      vp.focus({ preventScroll: true });
      return true;
    }
    if ((ev.key === "Delete" || ev.key === "Backspace") && sel) {
      ev.preventDefault();
      deleteSel();
      return true;
    }
    if (ev.key === "Escape") {
      if (pickFrom) endPick();
      else if (sel) select(null);
      else return false;
      return true;
    }
    if (key === "c" && !mod && sel?.kind === "node") {
      startPick(sel.id);
      return true;
    }
    if (mod && key === "d" && sel?.kind === "node") {
      ev.preventDefault();
      duplicate();
      return true;
    }
    return false;
  }
  vp.addEventListener("pointerdown", onPointerDown);
  vp.addEventListener("pointermove", onPointerMove);
  vp.addEventListener("pointerup", onPointerUp);
  vp.addEventListener("pointercancel", onPointerUp);
  vp.addEventListener("dblclick", onDblClick);
  vp.addEventListener("wheel", onWheel, { passive: false });
  shell.addEventListener("keydown", onKeyDown);
  pickbar.querySelector("button")!.addEventListener("click", endPick);
  toolbar.addEventListener("click", (ev) => {
    const act = (ev.target as Element).closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "undo") undo();
    else if (act === "redo") redo();
    else if (act === "delete") deleteSel();
    else if (act === "zoom-in") zoomCenter(1.2);
    else if (act === "zoom-out") zoomCenter(1 / 1.2);
    else if (act === "fit") fit();
  });
  const onResize = () => applyView();
  window.addEventListener("resize", onResize);

  applyView();
  renderChrome();
  renderPalette();
  renderAll();
  requestAnimationFrame(() => {
    renderEdges();
    fit();
  });

  return {
    getDiagram: () => cloneDiagram(state),
    setDiagram(diagram, opts = {}) {
      const keepView = opts.keepView ?? true;
      const next = normalizeDiagram(diagram);
      if (!opts.resetHistory && JSON.stringify(next) === JSON.stringify(state)) return;
      if (opts.resetHistory) {
        undoStack = [];
        redoStack = [];
      } else commit();
      const modeChanged = next.mode !== state.mode;
      state = next;
      fixSel();
      endPick();
      if (modeChanged) {
        renderPalette();
        renderChrome();
      }
      renderAll();
      if (!keepView) requestAnimationFrame(() => {
        renderEdges();
        fit();
      });
    },
    setLanguage(next) {
      if (next === lang) return;
      lang = next;
      renderChrome();
      renderPalette();
      renderAll();
    },
    select,
    fit,
    destroy() {
      window.removeEventListener("resize", onResize);
      palDrag?.ghost?.remove();
      shell.remove();
      nodeEls.clear();
    },
  };
}
