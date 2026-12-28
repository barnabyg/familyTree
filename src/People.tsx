import { Queue } from "./Queue.tsx";
import { Coverage } from "./Coverage.tsx";
import { ancestryFrom } from "./reachability.ts";
import { Impact } from "./Impact.tsx";
import { Timeline } from "./Timeline.tsx";
import { Duplicates } from "./Duplicates.tsx";
import { duplicateFindings } from "./duplicates.ts";
import { FindFix } from "./FindFix.tsx";
import type { Revision } from "./history.ts";
import { parentLinks, type ParentLink } from "./ancestry.ts";
import { Ancestry } from "./Ancestry.tsx";
import { useMemo, useState, useRef } from "react";
import type { Project } from "./gedcom.ts";
import { directory, normalise } from "./directory.ts";
import "./people.css";
import { audit } from "./chronology.ts";
import { Chronology, DateFindings } from "./Chronology.tsx";
import { Evidence } from "./Evidence.tsx";
import { Correction, type RevisionControls } from "./Revisions.tsx";

export function People({
  project,
  controls,
  version,
}: {
  project: Project & { history: Revision[]; protectedQuestions: string[] };
  controls: RevisionControls;
  version: number;
}) {
  const timeline = useRef<HTMLHeadingElement>(null);
  const people = useMemo(() => directory(project.records), [project]);
  const pairs = useMemo(() => duplicateFindings(people), [people]);
  const last = project.history.at(-1);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(people[0]?.id);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const links = useMemo(() => parentLinks(project.records), [project]);
  const reports = useMemo(() => audit(people, links), [people, links]);
  const [path, setPath] = useState<ParentLink[]>([]);
  function navigate(id: string, next: ParentLink[] = []) {
    setQuery("");
    setSelected(id);
    setPath(next);
  }
  const terms = normalise(query).split(/\s+/);
  const matches = people.filter((person) => terms.every((word) => person.query.includes(word)));
  const active = matches.find((person) => person.id === selected) ?? matches[0];
  const start = path[0]?.child.id ?? active?.id;
  const view = useMemo(() => (start ? ancestryFrom(links, start) : undefined), [links, start]);
  const report = reports.find((r) => r.person === active);
  if (!people.length) return <p>No individuals in this project.</p>;
  return (
    <section className="people" aria-label="People">
      <FindFix
        projectId={project.id}
        version={version}
        key={version}
        records={project.records}
        reports={reports}
        pairs={pairs}
        controls={controls}
        navigate={navigate}
        lastBatch={last?.automatic ? last.changes.length : 0}
        checked={last?.safe === true}
        protectedQuestions={project.protectedQuestions}
        datesResolved={last?.dates === true}
      />
      {view && (
        <Queue
          key={`queue-${view.start}-${version}`}
          project={project}
          reports={reports}
          links={links}
          people={byId}
          view={view}
          navigate={navigate}
        />
      )}
      <div className="directory">
        <label htmlFor="search">
          Find a person{" "}
          <small>
            {matches.length} of {people.length}
          </small>
        </label>
        <input
          id="search"
          type="search"
          placeholder="Name or variant"
          value={query}
          onChange={(event) => {
            setPath([]);
            setQuery(event.target.value);
          }}
        />
        <div className="results" key={query}>
          {matches.map((person) => (
            <button
              type="button"
              key={person.id}
              aria-pressed={person === active}
              onClick={() => {
                setPath([]);
                setSelected(person.id);
              }}
            >
              <strong>{person.aliases[0]}</strong>
              <span>{person.lifeDates || "Dates unknown"}</span>
              <span>{person.relatives.slice(0, 2).join(" · ") || person.id}</span>
            </button>
          ))}
        </div>
        <Chronology reports={reports} open={navigate} />
        <Duplicates findings={pairs} />
      </div>
      {active ? (
        <section key={`${active.id}-${version}`} className="profile" aria-label="Person details">
          <small>{active.id}</small>
          <h2>{active.aliases[0]}</h2>
          <Correction person={active.id} controls={controls} />
          {active.aliases.length > 1 && (
            <p>Also recorded as {active.aliases.slice(1).join(" · ")}</p>
          )}
          {active.relatives.length > 0 && <p>{active.relatives.join(" · ")}</p>}
          {active.notes.length > 0 && <p className="person-note">{active.notes.join("\n")}</p>}
          {report && <DateFindings report={report} />}
          <Ancestry
            people={byId}
            active={active}
            path={path}
            parents={links.get(active.id) ?? []}
            navigate={navigate}
          />
          {view && (
            <Impact
              key={`impact-${view.start}`}
              view={view}
              people={byId}
              active={active}
              parents={links.get(active.id) ?? []}
            />
          )}
          {view && (
            <Coverage
              key={`coverage-${view.start}`}
              view={view}
              records={project.records}
              links={links}
              reports={reports}
              navigate={(id, route) => {
                navigate(id, route);
                requestAnimationFrame(() => timeline.current?.focus());
              }}
            />
          )}
          <Evidence
            trust={controls.trust}
            documents={controls.documents}
            project={project.id}
            records={project.records}
            person={active}
            people={byId}
            parents={links.get(active.id) ?? []}
          />
          <Timeline person={active} heading={timeline} />
        </section>
      ) : (
        <p>No matching people. Try another name or spelling.</p>
      )}
    </section>
  );
}
