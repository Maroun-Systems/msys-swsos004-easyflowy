import { normalizeDiagram, type Diagram } from "@/easyflowy/model";

export type LibraryItem = { id: string; created: number; diagram: Diagram };
export type Library = { items: LibraryItem[]; current: string | null };

const KEY = "easyflowy.library.v1";

export function loadLibrary(): Library {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null") as { items?: unknown; current?: unknown } | null;
    const items: LibraryItem[] = [];
    for (const entry of Array.isArray(raw?.items) ? raw.items : []) {
      const item = entry as { id?: unknown; created?: unknown; diagram?: unknown };
      if (typeof item.id !== "string" || !item.id) continue;
      items.push({ id: item.id, created: typeof item.created === "number" ? item.created : 0, diagram: normalizeDiagram(item.diagram) });
    }
    items.sort((a, b) => a.created - b.created);
    const current = typeof raw?.current === "string" && items.some((item) => item.id === raw.current) ? raw.current : (items[0]?.id ?? null);
    return { items, current };
  } catch {
    return { items: [], current: null };
  }
}

export function saveLibrary(library: Library): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(library));
    return true;
  } catch {
    return false;
  }
}
