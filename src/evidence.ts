import type { ParentLink } from "./ancestry.ts";
import { text, values, type Person } from "./directory.ts";
import type { Entry } from "./gedcom.ts";

type Origin = { citation: Entry; scope: string; direct: boolean };
export type Reference = {
  key: string;
  ref: string;
  locator: string;
  source?: Entry;
  title: string;
  tree: boolean;
  origins: Origin[];
};

export function evidenceIndex(records: Entry[]) {
  const recordsById = new Map(records.map((record) => [record.id, record]));
  const owners = new Map<Entry, Entry>();
  for (const record of records) for (const field of record.children) owners.set(field, record);

  function resolve(id: string, tag: string) {
    const target = recordsById.get(id);
    if (target?.tag === tag) return target;
  }
  function notes(entry: Entry) {
    return values(entry, "NOTE").map((note) => {
      if (!pointer(note)) return note;
      const record = resolve(note, "NOTE");
      return record ? text(record) : `Missing note ${note}`;
    });
  }
  function references(origins: Origin[]) {
    const groups = new Map<string, Reference>();
    for (const origin of origins) {
      const citation = origin.citation;
      const ref = text(citation);
      const pages = values(citation, "PAGE");
      const key = JSON.stringify([ref, pages]);
      const source = resolve(ref, "SOUR");
      const title = source
        ? [...values(source, "TITL"), ...values(source, "ABBR")].join(" · ") || "Untitled source"
        : pointer(ref)
          ? `Missing source ${ref}`
          : ref || "Missing source";
      const tree =
        /\b(?:family|member|community|public|ancestry)\s+trees?\b|ancestry\.[^/]+\/family-tree\//i.test(
          title,
        );
      const group: Reference = groups.get(key) ?? {
        key,
        ref,
        source,
        title,
        tree,
        locator: pages.join(" / "),
        origins: [],
      };
      group.origins.push(origin);
      groups.set(key, group);
    }
    return [...groups.values()];
  }
  function eventOrigins(event: Person["timeline"][number], direct: boolean) {
    const owner = owners.get(event.fact);
    return citations(event.fact, `${owner?.id} · ${eventLabel(event)}`, direct);
  }
  function parentOrigins(person: Person, link: ParentLink) {
    const scope = `${link.child.id} · ${link.family.id}`;
    const role = link.parentRef.tag === "HUSB" ? "_FREL" : "_MREL";
    // Family membership by itself cannot identify which parent a source addresses.
    const associations = [...link.memberships, ...link.children];
    return [
      ...associations.flatMap((entry) =>
        entry.children
          .filter((field) => field.tag === role)
          .flatMap((field) =>
            citations(field, `${scope} · ${entry.tag} / ${role} ${field.value}`, true),
          ),
      ),
      ...associations.flatMap((entry) =>
        citations(entry, `${scope} · ${entry.tag} membership`, false),
      ),
      ...citations(
        link.parentRef,
        `${link.family.id} · ${link.parentRef.tag} ${link.parentId}`,
        false,
      ),
      ...citations(link.family, `${link.family.id} · Family`, false),
      ...citations(person.record, `${person.id} · Person`, false),
      ...person.timeline.flatMap((event) => eventOrigins(event, false)),
    ];
  }
  return { resolve, notes, references, eventOrigins, parentOrigins };
}

function pointer(value: string) {
  return /^@[^@\s]+@$/.test(value);
}
function citations(entry: Entry, scope: string, direct: boolean): Origin[] {
  return entry.children
    .filter((field) => field.tag === "SOUR")
    .map((citation) => ({ citation, scope, direct }));
}
export function eventLabel(event: Person["timeline"][number]) {
  return [event.title, event.dates.join(" / "), event.place, `#${event.position + 1}`]
    .filter(Boolean)
    .join(" · ");
}
