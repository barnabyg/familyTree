import { useMemo, useRef, useState } from "react";
import type { Person } from "./directory.ts";
import { duplicateFindings, type DuplicateFinding } from "./duplicates.ts";
import { Timeline } from "./Timeline.tsx";
import "./duplicates.css";

export function Duplicates({ people }: { people: Person[] }) {
  const findings = useMemo(() => duplicateFindings(people), [people]);
  const [pair, select] = useState<DuplicateFinding>();
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <details className="duplicates">
        <summary>Possible duplicates · {findings.length}</summary>
        <p>
          We compare recorded names and overlapping birth dates, then look for a shared birthplace
          or close relative.
        </p>
        {findings.map((finding) => (
          <button
            key={finding.id}
            type="button"
            onClick={() => {
              select(finding);
              dialog.current?.showModal();
            }}
          >
            <strong>{finding.names[0]}</strong>
            <small>
              {finding.left.id} and {finding.right.id} · {finding.dates.join(" / ")}
            </small>
          </button>
        ))}
      </details>
      <dialog
        ref={dialog}
        className="comparison"
        aria-label="Compare possible duplicates"
        onClose={() => select(undefined)}
      >
        <form method="dialog">
          <button type="submit">Close</button>
        </form>
        <h2>Possible duplicate</h2>
        {pair && (
          <>
            <p>
              Matching names · {pair.names.join(" / ")}
              <br />
              Overlapping births · {pair.dates.join(" / ")}
            </p>
            {pair.birthplace && <p>Shared birthplace · {pair.birthplace}</p>}
            {pair.relative && (
              <p>
                Shared relative · {pair.relative.aliases[0]} {pair.relative.id}
              </p>
            )}
            <p>Both records remain separate.</p>
            <div>
              {[pair.left, pair.right].map((person) => (
                <section className="profile" key={person.id} aria-label={person.id}>
                  <small>{person.id}</small>
                  <h2>{person.aliases[0]}</h2>
                  <p>{person.relatives.join(" · ")}</p>
                  <Timeline person={person} />
                </section>
              ))}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
