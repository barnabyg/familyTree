import type { ParentLink } from "./ancestry.ts";
import type { Person } from "./directory.ts";

export function Ancestry({
  people,
  active,
  path,
  parents,
  navigate,
}: {
  people: Map<string, Person>;
  active: Person;
  path: ParentLink[];
  parents: ParentLink[];
  navigate: (id: string, path: ParentLink[]) => void;
}) {
  const ids = [...path.map((link) => link.child.id ?? ""), active.id];
  return (
    <section className="ancestry" aria-label="Ancestry">
      <h3>Ancestry</h3>
      {path.length > 0 && (
        <>
          <nav aria-label="Ancestry path">
            {ids.map((id, i) => (
              <span key={id}>
                {i > 0 && (
                  <>
                    {" "}
                    → {path[i - 1].relationship} · {path[i - 1].family.id} →{" "}
                  </>
                )}
                {id === active.id ? (
                  <strong>{active.aliases[0]}</strong>
                ) : (
                  <button type="button" onClick={() => navigate(id, path.slice(0, i))}>
                    {people.get(id)?.aliases[0]} {id}
                  </button>
                )}
              </span>
            ))}
          </nav>
          <button type="button" onClick={() => navigate(active.id, [])}>
            Start here
          </button>
        </>
      )}
      <p>
        {path.length === 0 ? "Starting person" : `Generation +${path.length}`} ·{" "}
        {parents.length ? "Choose a parent to view their timeline." : "No recorded parents."}
      </p>
      <div className="parents">
        {parents.map((link) => {
          const parent = people.get(link.parentId);
          const cycle = ids.includes(link.parentId);
          return (
            <button
              key={
                link.family.id +
                ":" +
                link.parentRef.tag +
                ":" +
                link.parentId +
                ":" +
                link.family.children.indexOf(link.parentRef)
              }
              type="button"
              disabled={!parent || cycle}
              onClick={() => navigate(link.parentId, [...path, link])}
            >
              <strong>
                {parent?.aliases[0] ?? "Missing person"} {link.parentId}
              </strong>
              <small>
                {link.relationship} · {link.family.id} · {link.parentRef.tag}
              </small>
              {cycle && <strong>Cycle · already on this path</strong>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
