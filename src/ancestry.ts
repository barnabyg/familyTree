import type { Entry } from "./gedcom.ts";
import { values } from "./directory.ts";

export type ParentLink = {
  child: Entry;
  family: Entry;
  memberships: Entry[];
  children: Entry[];
  parentRef: Entry;
  parentId: string;
  relationship: string;
};

// Some exports record just one side of the child/family association.
export function parentLinks(records: Entry[]) {
  const families = new Map(records.filter((r) => r.tag === "FAM").map((r) => [r.id, r]));
  const memberships = new Map<string, Set<Entry>>();
  function add(id: string, family: Entry) {
    const set = memberships.get(id) ?? new Set<Entry>();
    set.add(family);
    memberships.set(id, set);
  }
  for (const family of families.values()) {
    for (const id of values(family, "CHIL")) add(id, family);
  }
  const result = new Map<string, ParentLink[]>();
  for (const child of records) {
    if (child.tag !== "INDI" || !child.id) continue;
    for (const id of values(child, "FAMC")) {
      const family = families.get(id);
      if (family) add(child.id, family);
    }
    const links: ParentLink[] = [];
    for (const family of memberships.get(child.id) ?? []) {
      const refs = child.children.filter((r) => r.tag === "FAMC" && r.value === family.id);
      const children = family.children.filter((r) => r.tag === "CHIL" && r.value === child.id);
      const associations = [...refs, ...children];
      for (const parentRef of family.children) {
        if (parentRef.tag !== "HUSB" && parentRef.tag !== "WIFE") continue;
        const specific = associations.flatMap((r) =>
          values(r, parentRef.tag === "HUSB" ? "_FREL" : "_MREL"),
        );
        const types = specific.length ? specific : associations.flatMap((r) => values(r, "PEDI"));
        links.push({
          child,
          family,
          memberships: refs,
          children,
          parentRef,
          parentId: parentRef.value,
          relationship: [...new Set(types)].join(" / ") || "Unknown",
        });
      }
    }
    result.set(child.id, links);
  }
  return result;
}
