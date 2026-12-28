import { useState } from "react";
import { collections, levels, policy, type Policy } from "./trust.ts";
import type { Project } from "./gedcom.ts";
import { values } from "./directory.ts";
import type { RevisionControls } from "./Revisions.tsx";
import "./trust.css";

export function TrustRegister({
  project,
  controls,
}: {
  project: Project;
  controls: RevisionControls;
}) {
  const [draft, set] = useState(controls.trust);
  const [filter, search] = useState("");
  const [saved, report] = useState("");
  const [open, toggle] = useState(false);
  function update(id: string, value?: Policy) {
    const next = { ...draft };
    if (value) next[id] = { rating: value.rating, automatic: value.automatic };
    else delete next[id];
    set(next);
    report("");
  }
  function row(id: string, title: string, note: string, defaultPolicy: Policy) {
    const current = draft[id] ?? defaultPolicy;
    return (
      <div className="trust-entry" key={id}>
        <div>
          <strong>{title}</strong>
          <br />
          <small>
            {note} · Default {defaultPolicy.rating}
          </small>
        </div>
        <select
          aria-label={`Trust for ${title}`}
          value={current.rating}
          onChange={(e) => update(id, { ...current, rating: e.target.value as Policy["rating"] })}
        >
          {levels.map((level) => (
            <option key={level}>{level}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            aria-label={`Automatic use for ${title}`}
            checked={current.automatic && !["Lead only", "Excluded"].includes(current.rating)}
            disabled={["Lead only", "Excluded"].includes(current.rating)}
            onChange={(e) => update(id, { ...current, automatic: e.target.checked })}
          />{" "}
          Automatic use
        </label>
        <button type="button" disabled={!draft[id]} onClick={() => update(id)}>
          Reset
        </button>
      </div>
    );
  }
  return (
    <details className="trust" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Source Trust Register · {Object.keys(controls.trust).length} overrides</summary>
      {open && (
        <>
          <p>
            Settings apply to this project. Automatic use allows a citation to support a new
            preferred date, subject to the evidence rules. Moderate sources can only corroborate.
            Lead only and Excluded cannot vote. Excluded sites are skipped by online searches.
          </p>
          <p>
            Hearth infers collections from titles. Check imported sources below to correct
            individual ratings. Previous revisions keep their settings.
          </p>
          {collections.map((c) => row(c.id, `${c.name} · ${c.collection}`, c.note, c))}
          <details>
            <summary>Individual imported sources</summary>
            <input
              aria-label="Filter imported sources"
              placeholder="Title or source ID"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            <div className="trust-scroll">
              {project.records.flatMap((r) => {
                if (r.tag !== "SOUR" || !r.id) return [];
                const title =
                  [...values(r, "TITL"), ...values(r, "ABBR")].join(" · ") || "Untitled source";
                const inherited = policy(draft, title);
                return `${title} ${r.id}`.toLowerCase().includes(filter.toLowerCase())
                  ? [row(r.id, `${title} ${r.id}`, `Inherits from ${inherited.name}`, inherited)]
                  : [];
              })}
            </div>
          </details>
          <button
            type="button"
            className="apply-safe"
            disabled={controls.busy}
            onClick={async () =>
              report(
                (await controls.change(`/trust?id=${project.id}`, JSON.stringify(draft)))
                  ? "Source settings saved."
                  : "Could not save settings.",
              )
            }
          >
            Save source settings
          </button>{" "}
          {saved}
        </>
      )}
    </details>
  );
}
