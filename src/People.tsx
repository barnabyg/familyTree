import { Coverage } from "./Coverage.tsx";
import { ancestryFrom } from "./reachability.ts";
import { Impact } from "./Impact.tsx";
import { parentLinks, type ParentLink } from "./ancestry.ts";
import { Ancestry } from "./Ancestry.tsx";
import { useMemo, useState } from "react";
import type { Project } from "./gedcom.ts";
import { directory, normalise } from "./directory.ts";
import "./people.css";
import { audit } from "./chronology.ts";
import { Chronology, DateFindings } from "./Chronology.tsx";
import { Evidence } from "./Evidence.tsx";

export function People({ project }: { project: Project }) {
  const people = useMemo(() => directory(project.records), [project]);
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
      </div>
      {active ? (
        <section key={active.id} className="profile" aria-label="Person details">
          <small>{active.id}</small>
          <h2>{active.aliases[0]}</h2>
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
              navigate={navigate}
            />
          )}
          <Evidence
            records={project.records}
            person={active}
            people={byId}
            parents={links.get(active.id) ?? []}
          />
          <h3>Timeline</h3>
          {active.timeline.length === 0 && <p>No recorded events.</p>}
          <ol aria-label="Timeline">
            {active.timeline.map((fact) => (
              <li key={fact.position}>
                <span>{fact.dates.join(" / ") || "Date unknown"}</span>
                <div>
                  <strong>{fact.title}</strong>
                  {fact.detail && <div>{fact.detail}</div>}
                  {fact.place && <div>{fact.place}</div>}
                  {fact.notes.length > 0 && <p className="person-note">{fact.notes.join("\n")}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <p>No matching people. Try another name or spelling.</p>
      )}
    </section>
  );
}
