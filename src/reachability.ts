import type { ParentLink } from "./ancestry.ts";

type Graph = Map<string, ParentLink[]>;
type Visit = { generation: number; via?: ParentLink };

// Map iteration visits newly appended parents in breadth-first order.
// Store just one shortest route per person, even when paths converge.
function visit(links: Graph, start: string, exclude?: ParentLink) {
  const reached = new Map<string, Visit>([[start, { generation: 0 }]]);
  for (const [id, { generation }] of reached) {
    for (const link of links.get(id) ?? []) {
      if (link === exclude || !links.has(link.parentId) || reached.has(link.parentId)) continue;
      reached.set(link.parentId, { generation: generation + 1, via: link });
    }
  }
  return reached;
}

export function ancestryFrom(links: Graph, start: string) {
  const reached = visit(links, start);
  // Peel off people with no remaining descendants. A shared parent only
  // becomes ready after the last reachable child, unlike a cycle.
  const incoming = new Map<string, number>();
  for (const id of reached.keys()) {
    for (const { parentId } of links.get(id) ?? []) {
      if (reached.has(parentId)) incoming.set(parentId, (incoming.get(parentId) ?? 0) + 1);
    }
  }
  const ready = [...reached.keys()].filter((id) => !incoming.has(id));
  for (const id of ready) {
    for (const { parentId } of links.get(id) ?? []) {
      const count = incoming.get(parentId);
      if (!count) continue;
      incoming.set(parentId, count - 1);
      if (count === 1) ready.push(parentId);
    }
  }
  const cyclic = ready.length !== reached.size;
  function pathTo(id: string) {
    const path: ParentLink[] = [];
    let link = reached.get(id)?.via;
    while (link) {
      path.push(link);
      link = reached.get(link.child.id ?? "")?.via;
    }
    return path.reverse();
  }
  function impact(link: ParentLink) {
    if (cyclic || !reached.has(link.child.id ?? "") || !links.has(link.parentId)) return undefined;
    const remaining = visit(links, start, link);
    return [...reached.keys()].filter((id) => !remaining.has(id));
  }
  return { start, reached, cyclic, pathTo, impact };
}

export type AncestryView = ReturnType<typeof ancestryFrom>;
