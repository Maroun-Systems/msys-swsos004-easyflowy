import { MODES, SHAPES, FALLBACK_SHAPE, type ModeKey, type RouteKind } from "./catalog";

export const DIAGRAM_FORMAT = "easyflowy.diagram.v1";
export const LIMITS = { nodes: 500, edges: 1000, label: 200, sub: 2000, name: 160, coordinate: 100000, size: 4000 } as const;

export type Side = "top" | "right" | "bottom" | "left";
export type Arrow = "end" | "both" | "none";

export type DiagramNode = {
  id: string;
  shape: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  sub: string;
  ref?: string;
};

export type DiagramEdge = {
  id: string;
  from: string;
  to: string;
  label: string;
  dashed: boolean;
  fromSide?: Side;
  toSide?: Side;
  route?: RouteKind;
  arrow?: Arrow;
};

export type Diagram = {
  format: typeof DIAGRAM_FORMAT;
  name: string;
  mode: ModeKey;
  route?: RouteKind;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
};

const SIDES: Side[] = ["top", "right", "bottom", "left"];
const ARROWS: Arrow[] = ["end", "both", "none"];
const ROUTE_KINDS: RouteKind[] = ["curve", "elbow", "straight"];

export const newId = (prefix: string) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function emptyDiagram(name: string, mode: ModeKey): Diagram {
  return { format: DIAGRAM_FORMAT, name, mode, nodes: [], edges: [] };
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const str = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const num = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | undefined =>
  options.includes(value as T) ? (value as T) : undefined;
const cleanId = (value: unknown) => (typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : null);

/* Reads any stored or imported diagram and returns one the editor can trust:
   unknown shapes fall back to a plain box, lines whose ends are gone are
   dropped, and every text and number stays inside the limits. */
export function normalizeDiagram(input: unknown): Diagram {
  const raw = record(input);
  const mode = oneOf(raw.mode, Object.keys(MODES) as ModeKey[]) ?? "process";
  const nodes: DiagramNode[] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(raw.nodes) ? raw.nodes : []) {
    if (nodes.length >= LIMITS.nodes) break;
    const n = record(item);
    const id = cleanId(n.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const shape = typeof n.shape === "string" && SHAPES[n.shape] ? n.shape : FALLBACK_SHAPE;
    const def = SHAPES[shape]!;
    const node: DiagramNode = {
      id,
      shape,
      x: num(n.x, 0, -LIMITS.coordinate, LIMITS.coordinate),
      y: num(n.y, 0, -LIMITS.coordinate, LIMITS.coordinate),
      w: num(n.w, def.w, 24, LIMITS.size),
      h: num(n.h, def.h, 24, LIMITS.size),
      label: str(n.label, LIMITS.label),
      sub: str(n.sub, LIMITS.sub),
    };
    const ref = cleanId(n.ref);
    if (ref) node.ref = ref;
    nodes.push(node);
  }
  const edges: DiagramEdge[] = [];
  const edgeIds = new Set<string>();
  for (const item of Array.isArray(raw.edges) ? raw.edges : []) {
    if (edges.length >= LIMITS.edges) break;
    const e = record(item);
    const id = cleanId(e.id);
    const from = cleanId(e.from);
    const to = cleanId(e.to);
    if (!id || !from || !to || from === to || edgeIds.has(id) || !seen.has(from) || !seen.has(to)) continue;
    edgeIds.add(id);
    const edge: DiagramEdge = { id, from, to, label: str(e.label, LIMITS.label), dashed: e.dashed === true };
    const fromSide = oneOf(e.fromSide, SIDES);
    const toSide = oneOf(e.toSide, SIDES);
    const route = oneOf(e.route, ROUTE_KINDS);
    const arrow = oneOf(e.arrow, ARROWS);
    if (fromSide) edge.fromSide = fromSide;
    if (toSide) edge.toSide = toSide;
    if (route) edge.route = route;
    if (arrow && arrow !== "end") edge.arrow = arrow;
    edges.push(edge);
  }
  const diagram: Diagram = {
    format: DIAGRAM_FORMAT,
    name: str(raw.name, LIMITS.name),
    mode,
    nodes,
    edges,
  };
  const route = oneOf(raw.route, ROUTE_KINDS);
  if (route) diagram.route = route;
  return diagram;
}

export const cloneDiagram = (diagram: Diagram): Diagram => JSON.parse(JSON.stringify(diagram)) as Diagram;
