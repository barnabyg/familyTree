import { policy, type Trust } from "./trust.ts";
import type { DocumentInfo } from "./gedcom.ts";
import { useMemo, useState } from "react";
import type { Entry } from "./gedcom.ts";
import { values, type Person } from "./directory.ts";
import type { ParentLink } from "./ancestry.ts";
import { eventLabel, evidenceIndex, type Reference } from "./evidence.ts";
import "./evidence.css";

type Index = ReturnType<typeof evidenceIndex>;

export function ReferenceDetails({
  group,
  index,
  trust,
}: {
  group: Reference;
  index: Index;
  trust?: Trust;
}) {
  const { source, origins } = group;
  const rule = trust && policy(trust, group.title, group.ref);
  return (
    <details className="reference">
      <summary>
        {group.title} · {group.locator || "No locator"} · {origins.length}{" "}
        {origins.length === 1 ? "reference" : "references"}
        {group.tree && <strong> · Family tree · not independent corroboration</strong>}
      </summary>
      {rule && (
        <p>
          {rule.name} · {rule.rating} ·{" "}
          {rule.automatic && !["Excluded", "Lead only"].includes(rule.rating)
            ? "Eligible for evidence ranking"
            : "Manual review only"}
        </p>
      )}
      {source && (
        <>
          <p>
            {[
              group.ref,
              ...values(source, "AUTH").map((value) => `Author · ${value}`),
              ...values(source, "PUBL").map((value) => `Publication · ${value}`),
              ...values(source, "TEXT"),
              ...index.notes(source),
            ].join("\n")}
          </p>
          {!source.children.some((e) => e.tag === "REPO") && <p>No repository recorded.</p>}
          {source.children
            .filter((e) => e.tag === "REPO")
            .map((ref) => {
              const repo = index.resolve(ref.value, "REPO");
              return (
                <p key={source.children.indexOf(ref)}>
                  <b>Repository</b> ·{" "}
                  {[
                    repo
                      ? values(repo, "NAME").join(" / ") || "Unnamed repository"
                      : "Missing repository",
                    ref.value,
                    ...values(ref, "CALN").map((value) => `Call number · ${value}`),
                    ...index.notes(ref),
                    ...(repo ? [...values(repo, "ADDR"), ...index.notes(repo)] : []),
                  ].join("\n")}
                </p>
              );
            })}
        </>
      )}
      {origins.map((origin) => {
        const { citation, scope, direct } = origin;
        const data = citation.children
          .filter((field) => field.tag === "DATA")
          .flatMap((d) => [...values(d, "DATE"), ...values(d, "TEXT"), ...index.notes(d)]);
        return (
          <p className="origin" key={origins.indexOf(origin)}>
            <b>{direct ? "Direct citation" : "Context only"}</b> ·{" "}
            {[scope, ...values(citation, "TEXT"), ...data, ...index.notes(citation)].join("\n")}
          </p>
        );
      })}
    </details>
  );
}

export function Evidence({
  trust,
  documents,
  project,
  records,
  person,
  people,
  parents,
}: {
  records: Entry[];
  trust: Trust;
  documents: DocumentInfo[];
  project: number;
  person: Person;
  people: Map<string, Person>;
  parents: ParentLink[];
}) {
  const index = useMemo(() => evidenceIndex(records), [records]);
  const [selection, setSelection] = useState(0);
  const parent = parents[selection];
  const event = person.timeline[selection - parents.length];
  if (!parent && !event) return null;
  const groups = index.references(
    parent ? index.parentOrigins(person, parent) : index.eventOrigins(event, true),
  );
  const direct = groups.filter((group) => group.origins.some((o) => o.direct));
  return (
    <section aria-label="Evidence" className="evidence">
      <h3>Evidence</h3>
      <label>
        Choose a claim
        <select value={selection} onChange={(e) => setSelection(Number(e.target.value))}>
          {parents.map((link, i) => (
            <option
              key={`${link.family.id}:${link.family.children.indexOf(link.parentRef)}`}
              value={i}
            >
              Parent · {people.get(link.parentId)?.aliases[0] ?? "Missing person"} · {link.parentId}{" "}
              · {link.relationship} · {link.family.id} · {link.parentRef.tag}
            </option>
          ))}
          {person.timeline.map((fact, i) => (
            <option key={fact.position + parents.length} value={i + parents.length}>
              {eventLabel(fact)}
            </option>
          ))}
        </select>
      </label>
      <p>
        {direct.length === 0
          ? "No direct citation in this export."
          : direct.every((g) => g.tree)
            ? "Only family trees cited directly."
            : "Direct citation recorded."}{" "}
        {parent && "Household and event records are clues only."}
      </p>
      {event &&
        documents
          .filter(
            (d) => event.fact.line === d.line || event.fact.children.some((f) => f.line === d.line),
          )
          .map((d) => (
            <p key={d.id}>
              Supporting document · Version {d.version} · {d.citation} ·{" "}
              <a href={`/document?id=${project}&file=${d.id}`}>View file · {d.name}</a>
            </p>
          ))}
      {groups.map((group) => (
        <ReferenceDetails trust={trust} key={selection + group.key} group={group} index={index} />
      ))}
    </section>
  );
}
