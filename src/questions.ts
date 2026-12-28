import type { ParentLink } from "./ancestry.ts";
import type { Report } from "./chronology.ts";
import { claimRows } from "./coverage.ts";
import type { Person } from "./directory.ts";
import { duplicateFindings } from "./duplicates.ts";
import { evidenceIndex } from "./evidence.ts";
import type { Project } from "./gedcom.ts";
import type { AncestryView } from "./reachability.ts";

export type Question = {
  id: string;
  kind: "birth" | "death" | "lifespan" | "parent" | "duplicate";
  person: Person;
  other?: Person;
  link?: ParentLink;
  title: string;
  issues: string[];
  facts: string[];
  state: "Open" | "Deferred" | "Resolved";
};

type Graph = Map<string, ParentLink[]>;
function closesCycle(links: Graph, link: ParentLink) {
  const seen = new Set([link.parentId]);
  for (const id of seen) {
    if (id === link.child.id) return true;
    for (const edge of links.get(id) ?? []) seen.add(edge.parentId);
  }
  return false;
}

export function questions(project: Project, reports: Report[], links: Graph) {
  const index = evidenceIndex(project.records);
  const people = reports.map((r) => r.person);
  const byId = new Map(people.map((p) => [p.id, p]));
  const result = new Map<string, Question>();
  function include(q: Question) {
    if (q.issues.length)
      result.set(q.id, { ...q, issues: [...new Set(q.issues)], facts: [...new Set(q.facts)] });
  }
  for (const report of reports) {
    const { person } = report;
    const { births, parents } = claimRows(report, links, index);
    const name = person.aliases[0];
    function examine(kind: Question["kind"], title: string, row?: (typeof births)[number]) {
      const link = row?.link;
      const issues: string[] = [],
        facts: string[] = [];
      const id = JSON.stringify(
        link
          ? [kind, person.id, link.family.id, link.parentRef.tag, link.parentId]
          : [kind, person.id],
      );
      for (const date of report.unknown) {
        if (date.kind !== kind) continue;
        issues.push("Unknown date");
        facts.push(`Excluded from date comparisons · ${date.label}`);
      }
      for (const finding of report.findings) {
        if (finding.subject !== (link ?? kind)) continue;
        issues.push(finding.prompt ? "Unusual age" : "Contradiction");
        facts.push(`${finding.title} · ${finding.reason}`, finding.left, finding.right);
      }
      if (link && closesCycle(links, link)) {
        issues.push("Contradiction", "Ancestry cycle");
        facts.push(
          "Following this link leads back to the child. Impact cannot be estimated reliably.",
        );
      }
      if (row) {
        if (row.status !== "Cited")
          issues.push(row.status === "Unknown" ? "Unknown evidence" : row.status);
        facts.push(`${row.status} · ${row.label}`);
        for (const group of row.groups)
          facts.push(
            [group.origins.some((o) => o.direct) ? "Direct" : "Context", group.title, group.locator]
              .filter(Boolean)
              .join(" · "),
          );
      }
      include({
        kind,
        id,
        person,
        link,
        other: link ? byId.get(link.parentId) : undefined,
        title,
        issues,
        facts,
        state: "Open",
      });
    }
    examine("birth", `When and where was ${name} born?`, births[0]);
    examine("death", `When did ${name} die?`);
    examine("lifespan", `Can the birth and death dates for ${name} both be correct?`);
    for (const row of parents) {
      const parent = row.link?.parentId ?? "";
      examine("parent", `Was ${byId.get(parent)?.aliases[0] ?? parent} a parent of ${name}?`, row);
    }
  }
  for (const pair of duplicateFindings(people)) {
    include({
      kind: "duplicate",
      id: pair.id,
      person: pair.left,
      other: pair.right,
      state: "Open",
      title: `Are these two records for ${pair.names[0]} the same person?`,
      issues: ["Possible duplicate"],
      facts: [
        `Matching names · ${pair.names.join(" / ")}`,
        `Overlapping births · ${pair.dates.join(" / ")}`,
        pair.birthplace
          ? `Shared birthplace · ${pair.birthplace}`
          : `Shared relative · ${pair.relative?.aliases[0]}`,
      ],
    });
  }
  return [...result.values()];
}

export function subjects(q: Question) {
  return q.kind === "duplicate" && q.other ? [q.person, q.other] : [q.person];
}

export function rank(questions: Question[], view: AncestryView, impactFirst: boolean) {
  const rows = questions.map((q) => {
    const lost = q.link ? view.impact(q.link) : undefined;
    const priority = q.issues.includes("Contradiction")
      ? 0
      : q.issues.some((i) => i === "Missing evidence" || i === "Tree only")
        ? 1
        : 2;
    return { q, lost, priority, inside: subjects(q).some((p) => view.reached.has(p.id)) };
  });
  return rows.sort((a, b) => {
    const severity = a.priority - b.priority;
    const impact = (b.lost?.length ?? -1) - (a.lost?.length ?? -1);
    return (
      (impactFirst ? impact || severity : severity || impact) ||
      (a.q.id < b.q.id ? -1 : a.q.id > b.q.id ? 1 : 0)
    );
  });
}
