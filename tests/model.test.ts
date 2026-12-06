import test from "node:test";
import assert from "node:assert/strict";
import { DIAGRAM_FORMAT, LIMITS, emptyDiagram, normalizeDiagram } from "../src/easyflowy/model";
import { MODES, PALETTES, SHAPES } from "../src/easyflowy/catalog";

test("an empty diagram carries the format, the name and the type", () => {
  const d = emptyDiagram("Onboarding", "sales");
  assert.deepEqual(d, { format: DIAGRAM_FORMAT, name: "Onboarding", mode: "sales", nodes: [], edges: [] });
});

test("every palette lists known shapes and every shape has both languages", () => {
  for (const [mode, keys] of Object.entries(PALETTES)) {
    assert.ok(MODES[mode as keyof typeof MODES], mode);
    for (const key of keys) assert.ok(SHAPES[key], key);
  }
  for (const [key, shape] of Object.entries(SHAPES)) {
    assert.ok(shape.name.en && shape.name.es, key);
  }
});

test("normalizing keeps a valid diagram as it is", () => {
  const d = {
    format: DIAGRAM_FORMAT,
    name: "Order",
    mode: "process",
    route: "elbow",
    nodes: [
      { id: "n1", shape: "proc.terminal", x: 0, y: 0, w: 150, h: 48, label: "Start", sub: "" },
      { id: "n2", shape: "proc.step", x: 0, y: 120, w: 160, h: 60, label: "Receive order", sub: "By email", ref: "1f0c2d0e-8f1a-4b6e-9c55-2b1d1b1c9a01" },
    ],
    edges: [{ id: "c1", from: "n1", to: "n2", label: "", dashed: false, fromSide: "bottom", toSide: "top", arrow: "both" }],
  };
  assert.deepEqual(normalizeDiagram(d), d);
});

test("normalizing repairs what an editor cannot trust", () => {
  const d = normalizeDiagram({
    name: 42,
    mode: "unknown",
    nodes: [
      { id: "a", shape: "no.such.shape", x: "1", y: 10.6, label: "x".repeat(500) },
      { id: "a", shape: "proc.step" },
      { id: "bad id!", shape: "proc.step" },
      { id: "b", shape: "proc.step", x: 1e9, w: 1 },
    ],
    edges: [
      { id: "e1", from: "a", to: "b", arrow: "end", route: "zigzag" },
      { id: "e2", from: "a", to: "missing" },
      { id: "e3", from: "a", to: "a" },
    ],
  });
  assert.equal(d.name, "");
  assert.equal(d.mode, "process");
  assert.deepEqual(d.nodes.map((n) => n.id), ["a", "b"]);
  assert.equal(d.nodes[0]!.shape, "arch.product");
  assert.equal(d.nodes[0]!.x, 0);
  assert.equal(d.nodes[0]!.y, 11);
  assert.equal(d.nodes[0]!.label.length, LIMITS.label);
  assert.equal(d.nodes[1]!.x, LIMITS.coordinate);
  assert.equal(d.nodes[1]!.w, 24);
  assert.deepEqual(d.edges, [{ id: "e1", from: "a", to: "b", label: "", dashed: false }]);
});

test("normalizing caps the number of shapes and lines", () => {
  const nodes = Array.from({ length: LIMITS.nodes + 5 }, (_, i) => ({ id: `n${i}`, shape: "note" }));
  assert.equal(normalizeDiagram({ nodes }).nodes.length, LIMITS.nodes);
});
