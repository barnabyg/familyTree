import { useState } from "react";
import type { AncestryView } from "./reachability.ts";
import type { Person } from "./directory.ts";
import type { ParentLink } from "./ancestry.ts";
import "./impact.css";

export function Impact({
  view,
  people,
  parents,
  active,
}: {
  view: AncestryView;
  people: Map<string, Person>;
  parents: ParentLink[];
  active: Person;
}) {
  const [selection, setSelection] = useState("");
  if (!parents.length) return null;
  const link = selection ? parents[Number(selection)] : undefined;
  const lost = link && view.impact(link);
  const start = people.get(view.start);
  return (
    <section aria-label="Link impact" className="impact">
      <label>
        Check a parent link
        <select value={selection} onChange={(e) => setSelection(e.target.value)}>
          <option value="">Whose connection depends on this link?</option>
          {parents.map((p, i) => (
            <option key={`${p.family.id}:${p.family.children.indexOf(p.parentRef)}`} value={i}>
              {active.aliases[0]} → {people.get(p.parentId)?.aliases[0] ?? "Missing person"}{" "}
              {p.parentId} · {p.family.id} · {p.parentRef.tag}
            </option>
          ))}
        </select>
      </label>
      {view.cyclic ? (
        <p>
          Impact unavailable · Cycle in the ancestry of {start?.aliases[0]} {view.start}.
        </p>
      ) : (
        link && (
          <div aria-live="polite">
            {lost ? (
              <>
                <strong>
                  {lost.length} {lost.length === 1 ? "ancestor" : "ancestors"} lost
                </strong>
                <p>
                  Without this link in the imported tree, {start?.aliases[0]} {view.start} would
                  lose these connections. Other paths still count. No records change.
                </p>
                {lost.map((id) => (
                  <div key={id}>
                    {people.get(id)?.aliases[0]} {id}
                  </div>
                ))}
              </>
            ) : (
              <p>Impact unavailable · Missing parent record.</p>
            )}
          </div>
        )
      )}
    </section>
  );
}
