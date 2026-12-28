import { SearchPlan } from "./SearchPlan.tsx";
import { byQuestion, latest, loadReviews, ReviewPanel } from "./ReviewPanel.tsx";
import { states, type Review } from "./reviews.ts";
import { useEffect, useMemo, useState, useRef } from "react";
import type { ParentLink } from "./ancestry.ts";
import type { Report } from "./chronology.ts";
import type { Person } from "./directory.ts";
import type { Project } from "./gedcom.ts";
import { questions, rank, subjects } from "./questions.ts";
import { ancestryFrom, type AncestryView } from "./reachability.ts";
import { Journal } from "./Journal.tsx";
import "./queue.css";

type Props = {
  project: Project;
  reports: Report[];
  links: Map<string, ParentLink[]>;
  people: Map<string, Person>;
  view: AncestryView;
  navigate: (id: string, path: ParentLink[]) => void;
};
export function Queue(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  function close() {
    dialog.current?.close();
  }
  return (
    <div className="research">
      <button
        type="button"
        onClick={() => {
          setOpened(true);
          dialog.current?.showModal();
        }}
      >
        Research queue
      </button>
      <dialog ref={dialog} aria-label="Research queue" onClose={() => setOpened(false)}>
        {opened && <Browser {...props} close={close} />}
      </dialog>
    </div>
  );
}

function Browser({
  project,
  reports,
  links,
  people,
  view,
  navigate,
  close,
}: Props & { close: () => void }) {
  const [reviews, setReviews] = useState<Review[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    loadReviews(project.id)
      .then(setReviews)
      .catch(() => setLoadFailed(true));
  }, [project.id]);
  const histories = useMemo(() => byQuestion(reviews ?? []), [reviews]);
  const [branch, setBranch] = useState("Selected ancestry");
  const [issue, setIssue] = useState("All issues");
  const [state, setState] = useState("Open");
  const [sort, setSort] = useState("Priority first");
  const [selected, select] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  function show(id: string) {
    select(id);
    requestAnimationFrame(() => {
      heading.current?.focus();
      heading.current?.closest("dialog")?.scrollTo(0, 0);
    });
  }
  const all = useMemo(() => questions(project, reports, links), [project, reports, links]);
  const ranked = useMemo(() => rank(all, view, sort === "Impact first"), [all, view, sort]);
  const name = (id: string) => [people.get(id)?.aliases[0], id].join(" ");
  const parents = links.get(view.start) ?? [];
  const root = parents.find((p) => p.parentId === branch);
  const via = useMemo(() => (root ? ancestryFrom(links, root.parentId) : undefined), [links, root]);
  function route(id: string) {
    if (root && via?.reached.has(id) && !view.cyclic) return [root, ...via.pathTo(id)];
    return view.pathTo(id);
  }
  const rows = ranked.map((row) => ({ ...row, review: latest(histories.get(row.q.id)) }));
  const filtered = rows.filter(({ q, inside, review }) => {
    if (state !== "All states" && state !== review.state) return false;
    if (issue !== "All issues" && !q.issues.includes(issue)) return false;
    if (via)
      return (
        (q.person.id === view.start && q.link?.parentId === branch) ||
        subjects(q).some((p) => via.reached.has(p.id))
      );
    return branch === "Whole project" || inside === (branch === "Selected ancestry");
  });
  const current = rows.find((r) => r.q.id === selected);
  const q = current?.q;
  const history = q ? (histories.get(q.id) ?? []) : [];
  function impact(lost?: string[]) {
    return lost ? `Impact · ${lost.length}` : "Impact unknown";
  }
  return (
    <>
      <div className="toolbar">
        {q ? (
          <button type="button" onClick={() => show("")}>
            Back to questions
          </button>
        ) : (
          <strong>Research queue</strong>
        )}
        <button type="button" onClick={close}>
          Close
        </button>
      </div>
      <h2 ref={heading} tabIndex={-1}>
        {q?.title ?? `Starting from ${name(view.start)}`}
      </h2>
      {loadFailed ? (
        <p role="alert">Could not load reviews. Close and reopen the queue to retry.</p>
      ) : !reviews ? (
        <p>Loading reviews…</p>
      ) : current && q ? (
        <article>
          <p>
            <button
              type="button"
              onClick={() => document.getElementById("review-heading")?.focus()}
            >
              Your review · {current.review.state} · {current.review.assessment} ↓
            </button>
          </p>
          <strong>Imported findings · {q.issues.join(" · ")}</strong>
          {q.facts.map((f) => (
            <p key={f}>{f}</p>
          ))}
          {subjects(q).map((person) => (
            <div key={person.id}>
              <p>
                {view.reached.has(person.id)
                  ? [view.start, ...route(person.id).map((p) => p.parentId)].map(name).join(" → ")
                  : `Outside selected ancestry · ${name(person.id)}`}
              </p>
              <button
                type="button"
                onClick={() => {
                  close();
                  navigate(person.id, route(person.id));
                }}
              >
                View timeline · {name(person.id)}
              </button>
            </div>
          ))}
          <h3>{impact(current.lost)}</h3>
          {current.lost ? (
            <p>
              Excluding this link from the imported tree disconnects {current.lost.length} ancestors
              from {name(view.start)}. {current.lost.map(name).join(" · ")}
            </p>
          ) : (
            <p>
              Impact requires a reachable parent link with both records present and no cycle in the
              selected ancestry.
            </p>
          )}
          <SearchPlan question={q} />
          <Journal key={q.id} project={project.id} question={q.id} />
          <ReviewPanel
            history={history}
            save={async (decision) =>
              setReviews(await loadReviews(project.id, { question: q.id, decision }))
            }
          />
        </article>
      ) : (
        <>
          <div className="queue-controls">
            <label>
              Branch
              <select value={branch} onChange={(e) => setBranch(e.target.value)}>
                <option>Selected ancestry</option>
                <option>Outside ancestry</option>
                <option>Whole project</option>
                {[...new Set(parents.map((p) => p.parentId))].map((id) => (
                  <option key={id} value={id}>
                    Via {name(id)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Issue type
              <select value={issue} onChange={(e) => setIssue(e.target.value)}>
                <option>All issues</option>
                {[...new Set(all.flatMap((q) => q.issues))].sort().map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
            <label>
              Review state
              <select value={state} onChange={(e) => setState(e.target.value)}>
                <option>All states</option>
                {states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Order
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option>Priority first</option>
                <option>Impact first</option>
              </select>
            </label>
          </div>
          <p>
            Priority puts contradictions first, then missing or tree-only evidence, then other
            leads. Larger known losses come first within each group. Impact first compares losses
            across groups. Unknown impact comes last in each comparison. Ties use the claim
            identifier.
          </p>
          <strong>{filtered.length} questions</strong>
          <ol>
            {filtered.map(({ q, lost, inside, review }) => (
              <li key={q.id}>
                <button type="button" onClick={() => show(q.id)}>
                  <strong>{q.title}</strong>
                  <span>
                    {q.issues.join(" · ")} · {impact(lost)}
                  </span>
                  <small>
                    {inside ? "Selected ancestry" : "Outside ancestry"} · {q.person.id}{" "}
                    {q.other?.id} {q.link?.family.id} · {review.state} · {review.assessment}
                  </small>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
