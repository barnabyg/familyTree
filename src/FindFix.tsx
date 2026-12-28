import { DateChoices } from "./DateChoices.tsx";
import { useMemo, useState } from "react";
import type { Report } from "./chronology.ts";
import type { Entry } from "./gedcom.ts";
import type { DuplicateFinding } from "./duplicates.ts";
import type { RevisionControls } from "./Revisions.tsx";
import { repairs, safePlan, type Repair } from "./repairs.ts";

function SafeSummary({ plan, controls }: { plan: Repair[]; controls: RevisionControls }) {
  const rules = new Map<string, Repair[]>();
  for (const item of plan) {
    const title = item.change.block ? "Omit exact repeats" : item.rule;
    const group = rules.get(title) ?? [];
    group.push(item);
    rules.set(title, group);
  }
  return (
    <>
      <div className="safe-rules">
        {[...rules].map(([title, items]) => {
          const unique = [
            ...new Map(items.map((item) => [item.change.before, item])).values(),
          ].slice(0, 3);
          const examples = unique
            .concat(items.slice(0, 3).filter((item) => !unique.includes(item)))
            .slice(0, 3);
          return (
            <section key={title}>
              <strong>
                {items.length} · {title}
              </strong>
              {examples.map(({ label, change, rule }) => (
                <div key={change.line}>
                  <small>{change.block ? rule : label}</small>
                  <div>
                    <del>{change.before}</del> → <ins>{change.after}</ins>
                  </div>
                </div>
              ))}
            </section>
          );
        })}
      </div>
      <p>
        {plan.length === 1 ? "One change" : `All ${plan.length} changes`} will be saved in one
        reversible revision. Hearth checks people, relationships, evidence and date meanings before
        saving.
      </p>
      <button
        className="apply-safe"
        type="button"
        disabled={controls.busy}
        onClick={() =>
          controls.save({
            safe: true,
            reason: "Fix all safe issues and verify the exported GEDCOM",
          })
        }
      >
        Fix all safe issues
      </button>
    </>
  );
}

export function FindFix({
  projectId,
  version,
  records,
  reports,
  pairs,
  controls,
  navigate,
  lastBatch,
  checked,
  protectedQuestions,
  datesResolved,
}: {
  records: Entry[];
  projectId: number;
  version: number;
  reports: Report[];
  pairs: DuplicateFinding[];
  controls: RevisionControls;
  navigate: (id: string) => void;
  lastBatch: number;
  checked: boolean;
  protectedQuestions: string[];
  datesResolved: boolean;
}) {
  const fixes = useMemo(() => repairs(records), [records]);
  const [open, setOpen] = useState(false);
  const plan = useMemo(() => safePlan(records, fixes), [records, fixes]);
  const [individual, setIndividual] = useState(false);
  const [selected, select] = useState(() => new Set(fixes.map((f) => f.change.line)));
  const review = reports.filter((r) => r.findings.length || r.unknown.length);
  const groups = new Map<string, typeof fixes>();
  for (const f of fixes) {
    const group = f.change.block
      ? "Repeated entries"
      : controls.fields.get(f.change.line)?.entry.tag === "DATE"
        ? "Dates"
        : "Places";
    const items = groups.get(group) ?? [];
    items.push(f);
    groups.set(group, items);
  }
  const [filter, setFilter] = useState("");
  const visible = groups.get(filter) ?? fixes;
  const allVisible = visible.every((f) => selected.has(f.change.line));
  function inspect(id: string) {
    navigate(id);
    requestAnimationFrame(() =>
      document.querySelector(".people > .profile")?.scrollIntoView({ block: "start" }),
    );
  }
  return (
    <details className="find-fix" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Find and fix · {plan.length} suggested {plan.length === 1 ? "fix" : "fixes"} ·{" "}
        {review.length} {review.length === 1 ? "person" : "people"} to review · {pairs.length}{" "}
        possible duplicate {pairs.length === 1 ? "pair" : "pairs"}
        {datesResolved && (
          <span className="safe-passed">
            {lastBatch} preferred {lastBatch === 1 ? "date" : "dates"} saved · Alternatives retained
          </span>
        )}
        {checked && (
          <span className="safe-passed">
            Integrity checks passed · {lastBatch} {lastBatch === 1 ? "change" : "changes"} saved in
            one revision
          </span>
        )}
      </summary>
      {open && (
        <>
          {lastBatch > 0 && !datesResolved && (
            <p>
              Last revision applied {lastBatch} {lastBatch === 1 ? "fix" : "fixes"}. Use Revision
              history to compare or restore.
            </p>
          )}
          <h3>Automatic fixes</h3>
          {fixes.length === 0 ? (
            <p>No automatic fixes available for this version.</p>
          ) : (
            <>
              <p>
                Check date and place formatting and exact repeats of names, births or deaths. The
                first copy stays. No people are merged.
              </p>
              {plan.length > fixes.length && (
                <p>
                  The total includes repeats that become visible after formatting. Individual
                  selection shows the first pass only.
                </p>
              )}
              {!individual && <SafeSummary plan={plan} controls={controls} />}
              <details
                className="individual-fixes"
                onToggle={(e) => setIndividual(e.currentTarget.open)}
              >
                <summary>Choose individual fixes instead</summary>
                {individual && (
                  <>
                    <label>
                      Show suggestions
                      <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                        <option value="">All ({fixes.length})</option>
                        {[...groups].map(([group, items]) => (
                          <option key={group} value={group}>
                            {group} ({items.length})
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const next = new Set(selected);
                        for (const f of visible) {
                          if (allVisible) next.delete(f.change.line);
                          else next.add(f.change.line);
                        }
                        select(next);
                      }}
                    >
                      {filter
                        ? allVisible
                          ? "Clear shown"
                          : "Select shown"
                        : allVisible
                          ? "Clear selection"
                          : "Select all fixes"}
                    </button>
                    {filter && (
                      <p>
                        {selected.size - visible.filter((f) => selected.has(f.change.line)).length}{" "}
                        selected outside this view. Applying includes all selected fixes.
                      </p>
                    )}
                    <div className="repair-list" key={filter}>
                      {visible.map(({ change, rule, label }) => (
                        <label key={change.line}>
                          <input
                            type="checkbox"
                            checked={selected.has(change.line)}
                            onChange={(e) => {
                              const next = new Set(selected);
                              if (e.target.checked) next.add(change.line);
                              else next.delete(change.line);
                              select(next);
                            }}
                          />
                          <span>
                            <strong>{label}</strong>
                            <br />
                            <small>{rule}</small>
                            <br />
                            <del>{change.before}</del> → <ins>{change.after}</ins>
                          </span>
                        </label>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={controls.busy || !selected.size}
                      onClick={() =>
                        controls.save({
                          repairs: [...selected],
                          reason:
                            "Standardise formatting or omit exact repeats selected in Find and fix",
                        })
                      }
                    >
                      Apply selected fixes ({selected.size})
                    </button>
                    <p>
                      Saved together as one reversible revision. The original GEDCOM stays
                      unchanged.
                    </p>
                  </>
                )}
              </details>
            </>
          )}
          <DateChoices
            projectId={projectId}
            version={version}
            records={records}
            reports={reports}
            controls={controls}
            protectedQuestions={protectedQuestions}
          />
          <h3>Needs review</h3>
          <p>
            Check conflicting dates and unusual ages against sources before changing a profile.
            Compare potential matches under Possible duplicates.
          </p>
          <div className="repair-list">
            {review.map((r) => (
              <button type="button" key={r.person.id} onClick={() => inspect(r.person.id)}>
                {r.person.aliases[0]} {r.person.id} ·{" "}
                {[
                  ...new Set(r.findings.map((f) => f.title)),
                  ...(r.unknown.length ? ["Unrecognised or ambiguous date"] : []),
                ].join(", ")}
              </button>
            ))}
            {pairs.map((p) => (
              <button type="button" key={p.id} onClick={() => inspect(p.left.id)}>
                Possible match · {p.names[0]} {p.left.id} and {p.right.id}
              </button>
            ))}
            {!review.length && !pairs.length && <p>No chronology or matching issues found.</p>}
          </div>
        </>
      )}
    </details>
  );
}
