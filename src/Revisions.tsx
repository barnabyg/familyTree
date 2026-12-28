import { RecordFiles } from "./RecordFiles.tsx";
import { useState } from "react";
import { differences, type editable, type Change, type Revision } from "./history.ts";
import "./revisions.css";

export type RevisionControls = {
  trust: import("./trust.ts").Trust;
  documents: import("./gedcom.ts").DocumentInfo[];
  change: (path: string, data: File | string) => Promise<boolean>;
  fields: ReturnType<typeof editable>;
  busy: boolean;
  save: (
    request: { reason: string } & (
      | { line: number; value: string }
      | { restored: number }
      | { repairs: number[] }
      | { dateLines: number[] }
      | { safe: true }
    ),
  ) => void;
};

function Preview({ changes, fields }: { changes: Change[]; fields: RevisionControls["fields"] }) {
  return (
    <div className="changes">
      {changes.map((c) => (
        <div key={c.line}>
          <small>{fields.get(c.line)?.label ?? `Original line ${c.line}`}</small>
          <div>
            <del>{c.before}</del> → <ins>{c.after}</ins>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Correction({ person, controls }: { person: string; controls: RevisionControls }) {
  const options = [...controls.fields].filter(([, f]) => f.person === person);
  const [line, choose] = useState(options[0]?.[0]);
  const [value, setValue] = useState(options[0]?.[1].entry.value ?? "");
  const [reason, explain] = useState("");
  const field = controls.fields.get(line);
  if (!field) return null;
  const before = field.entry.value;
  return (
    <details className="revisions">
      <summary>Edit birth or death details</summary>
      <label>
        Recorded field
        <select
          value={line}
          onChange={(e) => {
            const next = Number(e.target.value);
            choose(next);
            setValue(controls.fields.get(next)?.entry.value ?? "");
            explain("");
          }}
        >
          {options.map(([id, f]) => (
            <option key={id} value={id}>
              {f.label} · {f.entry.value}
            </option>
          ))}
        </select>
      </label>
      <label>
        New value
        <input value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      {value.trim() && before !== value.trim() && (
        <Preview fields={controls.fields} changes={[{ line, before, after: value.trim() }]} />
      )}
      <label>
        Reason for correction
        <input maxLength={500} value={reason} onChange={(e) => explain(e.target.value)} />
      </label>
      <button
        type="button"
        disabled={controls.busy || !reason.trim() || !value.trim() || value.trim() === before}
        onClick={() => controls.save({ line, value: value.trim(), reason })}
      >
        Save revision
      </button>
    </details>
  );
}

export function Revisions({
  history,
  id,
  controls,
}: {
  history: Revision[];
  id: number;
  controls: RevisionControls;
}) {
  const current = history.length;
  const [from, setFrom] = useState(Math.max(0, current - 1));
  const [to, setTo] = useState(current);
  const [restore, setRestore] = useState(false);
  const [reason, explain] = useState("");
  const versions = Array.from({ length: current + 1 }, (_, i) => current - i);
  const options = versions.map((v) => (
    <option key={v} value={v}>
      Version {v}
      {v === 0 ? " · Original" : ""}
      {v === current ? " · Current" : ""}
    </option>
  ));
  const changes = differences(history, from, to);
  const undo = differences(history, current, from);
  return (
    <details className="revisions">
      <summary>
        Revision history · Version {current}
        {!current && " · Original"}
      </summary>
      <p>
        Save corrections from a person’s profile. Restoring adds a new version and keeps all
        research.
      </p>
      {current > 0 && (
        <>
          <div className="revision-comparison">
            <label>
              Compare from
              <select
                value={from}
                onChange={(e) => {
                  setFrom(Number(e.target.value));
                  setRestore(false);
                }}
              >
                {options}
              </select>
            </label>
            <label>
              Compare to
              <select
                value={to}
                onChange={(e) => {
                  setTo(Number(e.target.value));
                  setRestore(false);
                }}
              >
                {options}
              </select>
            </label>
          </div>
          {!restore &&
            (changes.length ? (
              <Preview changes={changes} fields={controls.fields} />
            ) : (
              <p>No differences.</p>
            ))}
          {!restore && !!undo.length && (
            <button
              type="button"
              onClick={() => {
                setTo(current);
                setRestore(true);
                explain("");
              }}
            >
              Restore version {from}
            </button>
          )}
          {restore && (
            <div>
              <p>
                Version {current + 1} will match version {from}. Review the changes below.
              </p>
              <Preview changes={undo} fields={controls.fields} />
              <label>
                Reason for restoring
                <input maxLength={500} value={reason} onChange={(e) => explain(e.target.value)} />
              </label>
              <button
                type="button"
                disabled={controls.busy || !reason.trim()}
                onClick={() => controls.save({ restored: from, reason })}
              >
                Confirm restore
              </button>{" "}
              <button type="button" onClick={() => setRestore(false)}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
      {versions.map((v) => {
        const revision = history[v - 1];
        return (
          <div key={v} className="revision-row">
            <div>
              <strong>
                Version {v}
                {v === current ? " · Current" : ""}
              </strong>
              {revision ? (
                <>
                  <small>
                    {" "}
                    ·{" "}
                    {revision.restored === null
                      ? revision.automatic
                        ? revision.dates
                          ? "Evidence-ranked dates"
                          : revision.safe
                            ? "Automatic fixes · Integrity checks passed"
                            : "Automatic fixes"
                        : "Manual correction"
                      : `Restored version ${revision.restored}`}{" "}
                    · {new Date(revision.recorded).toLocaleString()}
                  </small>
                  <div>{revision.reason}</div>
                  {revision.automatic && (
                    <RecordFiles project={id} version={v} revision={revision} controls={controls} />
                  )}
                  <details>
                    <summary>View changes ({revision.changes.length})</summary>
                    <Preview changes={revision.changes} fields={controls.fields} />
                  </details>
                </>
              ) : (
                " · Original import"
              )}
            </div>
            <a href={`/version?id=${id}&version=${v}`}>Download version {v}</a>
          </div>
        );
      })}
    </details>
  );
}
