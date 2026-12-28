import { useState, type ReactNode } from "react";
import type { Entry } from "./gedcom.ts";
import type { ParentLink } from "./ancestry.ts";
import type { Report } from "./chronology.ts";
import type { AncestryView } from "./reachability.ts";
import { evidenceIndex } from "./evidence.ts";
import { ReferenceDetails } from "./Evidence.tsx";
import { coverage, type ClaimRow } from "./coverage.ts";
import "./coverage.css";

function counts(rows: ClaimRow[]) {
  const cited = rows.filter((r) => r.status === "Cited" || r.status === "Tree only").length;
  return `${cited}/${rows.length} · ${rows.filter((r) => r.status === "Unknown").length} unknown`;
}

type Props = {
  view: AncestryView;
  records: Entry[];
  links: Map<string, ParentLink[]>;
  reports: Report[];
  navigate: (id: string, path: ParentLink[]) => void;
};

function GenerationDetails({
  summary,
  children,
}: {
  summary: ReactNode;
  children: () => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details className="generation" onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>{summary}</summary>
      {expanded && children()}
    </details>
  );
}

function Breakdown({ view, records, links, reports, navigate }: Props) {
  const index = evidenceIndex(records);
  const generations = coverage(view, reports, links, index);
  function claims(rows: ClaimRow[]) {
    return rows.map(({ person, link, label, status, groups, conflict }) => (
      <div
        className="claim"
        key={
          link
            ? JSON.stringify([
                person.id,
                link.family.id,
                link.family.children.indexOf(link.parentRef),
              ])
            : person.id
        }
      >
        <strong>
          {status}
          {conflict && " · Birth conflict"}
        </strong>
        <p>
          {person.aliases[0]} {person.id} · {label}
        </p>
        {groups.map((group) => (
          <ReferenceDetails group={group} index={index} key={group.key} />
        ))}
        <button type="button" onClick={() => navigate(person.id, view.pathTo(person.id))}>
          Timeline · {person.aliases[0]} {person.id}
        </button>
      </div>
    ));
  }
  return (
    <>
      <p>
        Starting person · {generations[0].births[0].person.aliases[0]} {view.start}. Each person
        counts once at the nearest generation. Links count at the child’s generation.
      </p>
      <p>
        Totals include unknowns (absent births, missing parents or unresolved citations). One cited
        birth alternative counts. Tree-only citations count but need independent checks. Household
        records alone cannot establish parentage. A gap in this export does not disprove a
        relationship.
      </p>
      {view.cyclic && <p>Cycle detected. Generations show shortest paths only.</p>}
      {generations.map(({ births, parents }, i) => (
        <GenerationDetails
          key={births[0].person.id}
          summary={
            <>
              <strong>Generation {i}</strong>
              <span>Cited births · {counts(births)}</span>
              <span>Direct parent links · {counts(parents)}</span>
              <span>Birth conflicts · {births.filter((r) => r.conflict).length}</span>
            </>
          }
        >
          {() => (
            <>
              <h4>Births</h4>
              {claims(births)}
              <h4>Parent links</h4>
              {parents.length ? claims(parents) : <p>No parent links recorded.</p>}
            </>
          )}
        </GenerationDetails>
      ))}
    </>
  );
}

export function Coverage(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details className="coverage" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Evidence coverage by generation</summary>
      {open && <Breakdown {...props} />}
    </details>
  );
}
