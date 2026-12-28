import { policy } from "./trust.ts";
import { useMemo, useState } from "react";
import type { Report } from "./chronology.ts";
import type { Entry } from "./gedcom.ts";
import type { RevisionControls } from "./Revisions.tsx";
import { dateChoices } from "./dateChoices.ts";
import { localResearch } from "./leads.ts";
import { EvidenceSearch } from "./EvidenceSearch.tsx";

export function DateChoices({
  projectId,
  version,
  records,
  reports,
  protectedQuestions,
  controls,
}: {
  records: Entry[];
  projectId: number;
  version: number;
  reports: Report[];
  protectedQuestions: string[];
  controls: RevisionControls;
}) {
  const cases = useMemo(
    () => dateChoices(records, protectedQuestions, reports, controls.trust),
    [records, protectedQuestions, reports, controls.trust],
  );
  const ready = cases.filter((c) => c.change);
  const research = useMemo(
    () => localResearch(records, reports, cases, controls.trust),
    [records, reports, cases, controls.trust],
  );
  const held = cases.filter((c) => !c.change);
  const [excluded, setExcluded] = useState(new Set<string>());
  const lines = ready.flatMap((c) =>
    c.change && !excluded.has(c.question) ? [c.change.line] : [],
  );
  if (!cases.length) return null;
  function comparison(c: (typeof cases)[number]) {
    return (
      <details key={c.question} className="date-choice">
        <summary>
          {c.label} · {c.change ? `Prefer ${c.ranked[0].date}` : c.hold}
        </summary>
        {c.ranked.map((candidate, i) => (
          <div key={candidate.line ?? candidate.date}>
            <strong>
              {candidate.date || "Date unknown"}
              {c.change && i === 0 ? " · Proposed preference" : ""}
            </strong>
            <div>{candidate.basis}</div>
            {candidate.refs.map((ref) => (
              <div key={ref.key}>
                <small>
                  {ref.title} {ref.locator} · {policy(controls.trust, ref.title, ref.ref).rating}{" "}
                  {ref.tree ? "· Tree" : ""}{" "}
                  {!candidate.sources.includes(ref) ? "· Shared with another date" : ""}
                </small>
              </div>
            ))}
          </div>
        ))}
      </details>
    );
  }
  return (
    <section aria-label="Date conflicts" className="date-choices">
      <h3>Conflicting birth and death dates</h3>
      <p>
        {ready.length} with stronger evidence · {held.length} left for review
      </p>
      <p>
        Hearth ranks citations on each event using recorded quality and source titles. Titles are
        clues. Hearth has not inspected the original documents. Repeated citations do not add votes.
      </p>
      {ready.length > 0 && (
        <>
          {ready.map((c) => (
            <div className="date-proposal" key={c.question}>
              <input
                type="checkbox"
                aria-label={`Include ${c.label}`}
                checked={!excluded.has(c.question)}
                onChange={(e) => {
                  const next = new Set(excluded);
                  if (e.target.checked) next.delete(c.question);
                  else next.add(c.question);
                  setExcluded(next);
                }}
              />
              {comparison(c)}
            </div>
          ))}
          <p>
            Use the preferred dates for the directory and chronology. Keep all alternatives and
            citations on the timeline and in the GEDCOM. Undo this batch in Revision history.
          </p>
          <button
            type="button"
            className="apply-safe"
            disabled={controls.busy || !lines.length}
            onClick={() =>
              controls.save({
                dateLines: lines,
                reason: "Prefer dates with stronger event citations. Alternatives retained.",
              })
            }
          >
            Resolve supported dates ({lines.length})
          </button>
        </>
      )}
      {held.length > 0 && (
        <EvidenceSearch
          trust={controls.trust}
          research={research}
          project={projectId}
          version={version}
        />
      )}
      {held.length > 0 && (
        <details>
          <summary>Why these dates still need review ({held.length})</summary>
          {held.map(comparison)}
        </details>
      )}
    </section>
  );
}
