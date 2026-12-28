import type { ParentLink } from "./ancestry.ts";
import type { Report } from "./chronology.ts";
import { names, type Person } from "./directory.ts";
import { eventLabel, type evidenceIndex, type Reference } from "./evidence.ts";
import type { AncestryView } from "./reachability.ts";

type Status = "Missing evidence" | "Tree only" | "Cited" | "Unknown";
export type ClaimRow = {
  person: Person;
  label: string;
  status: Status;
  groups: Reference[];
  link?: ParentLink;
  conflict?: boolean;
};
export type Generation = { births: ClaimRow[]; parents: ClaimRow[] };

function support(groups: Reference[]): Status {
  const direct = groups.filter((g) => g.origins.some((o) => o.direct));
  if (!direct.length) return "Missing evidence";
  const usable = direct.filter((g) => g.source || (g.ref.trim() && !/^@[^@]+@$/.test(g.ref)));
  if (!usable.length) return "Unknown";
  return usable.every((g) => g.tree) ? "Tree only" : "Cited";
}

export function claimRows(
  report: Report,
  links: Map<string, ParentLink[]>,
  index: ReturnType<typeof evidenceIndex>,
) {
  const { person } = report;
  const row: Generation = { births: [], parents: [] };

  const births = person.timeline.filter((event) => !event.alternative && event.tag === "BIRT");
  const groups = index.references(births.flatMap((event) => index.eventOrigins(event, true)));
  row.births.push({
    person,
    groups,
    label: births.map(eventLabel).join(" / ") || "No recorded birth",
    status: births.length ? support(groups) : "Unknown",
    conflict: report.birthConflict,
  });
  for (const link of links.get(person.id) ?? []) {
    const parent = index.resolve(link.parentId, "INDI");
    const references = index.references(index.parentOrigins(person, link));
    row.parents.push({
      person,
      link,
      groups: references,
      status: parent ? support(references) : "Unknown",
      label: `→ ${parent ? names(parent)[0] : "Missing parent"} ${link.parentId} · ${link.relationship} · ${link.family.id} · ${link.parentRef.tag}`,
    });
  }
  return row;
}
export function coverage(
  view: AncestryView,
  reports: Report[],
  links: Map<string, ParentLink[]>,
  index: ReturnType<typeof evidenceIndex>,
) {
  const people = new Map(reports.map((r) => [r.person.id, r]));
  const generations: Generation[] = [];
  for (const [id, { generation }] of view.reached) {
    const report = people.get(id);
    if (!report) continue;
    generations[generation] ??= { births: [], parents: [] };
    const claims = claimRows(report, links, index);
    generations[generation].births.push(...claims.births);
    generations[generation].parents.push(...claims.parents);
  }
  return generations;
}
