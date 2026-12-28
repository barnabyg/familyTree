import type { Entry } from "./gedcom.ts";
import { names } from "./directory.ts";

export type Change = {
  line: number;
  before: string;
  after: string;
  block?: true;
  preference?: true;
};
export type Revision = {
  trust?: import("./trust.ts").Trust;
  recorded: string;
  reason: string;
  restored: number | null;
  automatic?: true;
  safe?: true;
  dates?: true;
  changes: Change[];
};

export function editable(records: Entry[]) {
  const fields = new Map<number, { entry: Entry; label: string; person: string }>();
  for (const person of records) {
    if (person.tag !== "INDI" || !person.id) continue;
    const name = names(person)[0];
    for (const event of person.children) {
      if (event.tag !== "BIRT" && event.tag !== "DEAT") continue;
      for (const entry of event.children) {
        if (!entry.line || !entry.value || entry.children.length) continue;
        const label = `${name} ${person.id} · ${event.tag === "BIRT" ? "Birth" : "Death"} ${entry.tag === "DATE" ? "date" : "place"} · Line ${entry.line}`;
        fields.set(entry.line, { entry, label, person: person.id });
      }
    }
  }
  return fields;
}

// Revision zero is the byte-for-byte import. Line anchors always refer to that import.
export function differences(history: Revision[], from: number, to: number) {
  const net = new Map<number, Change>();
  for (const revision of history.slice(Math.min(from, to), Math.max(from, to))) {
    for (const change of revision.changes) {
      const key = change.preference ? -change.line : change.line;
      net.set(key, { ...change, before: net.get(key)?.before ?? change.before });
    }
  }
  return [...net.values()]
    .filter((c) => c.before !== c.after)
    .map((c) => (from <= to ? c : { ...c, before: c.after, after: c.before }));
}
