import type { Ref } from "react";
import type { Person } from "./directory.ts";
export function Timeline({
  person,
  heading,
}: {
  person: Person;
  heading?: Ref<HTMLHeadingElement>;
}) {
  return (
    <>
      <h3 ref={heading} tabIndex={-1}>
        Timeline
      </h3>
      {person.timeline.length === 0 && <p>No recorded events.</p>}
      <ol aria-label="Timeline">
        {person.timeline.map((fact) => (
          <li key={fact.position}>
            <span>{fact.dates.join(" / ") || "Date unknown"}</span>
            <div>
              <strong>{fact.title}</strong>
              {fact.preferred && <div>Preferred date · Evidence ranking</div>}
              {fact.alternative && <div>Alternative date retained</div>}
              {fact.detail && <div>{fact.detail}</div>}
              {fact.place && <div>{fact.place}</div>}
              {fact.notes.length > 0 && <p className="person-note">{fact.notes.join("\n")}</p>}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
