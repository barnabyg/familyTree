import { useState } from "react";
import type { Revision } from "./history.ts";
import type { RevisionControls } from "./Revisions.tsx";

export function RecordFiles({
  controls,
  project,
  version,
  revision,
}: {
  controls: RevisionControls;
  project: number;
  version: number;
  revision: Revision;
}) {
  const [line, choose] = useState(revision.changes[0].line);
  const [citation, describe] = useState("");
  const [file, pick] = useState<File>();
  const [message, notify] = useState("");
  const [open, toggle] = useState(false);
  const docs = controls.documents.filter((d) => d.version === version);
  function label(n: number) {
    const c = revision.changes.find((c) => c.line === n);
    return [controls.fields.get(n)?.label ?? `Line ${n}`, c?.before, "→", c?.after].join(" ");
  }
  return (
    <details className="record-files" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Supporting documents ({docs.length})</summary>
      {open && (
        <>
          {docs.map((d) => {
            const url = `/document?id=${project}&file=${d.id}`;
            return (
              <div key={d.id}>
                <small>{label(d.line)}</small>
                <p>
                  {d.citation} · {new Date(d.recorded).toLocaleDateString()}
                </p>
                {!/\.pdf$/i.test(d.name) && (
                  <a href={`${url}&view`} target="_blank" rel="noreferrer">
                    <img loading="lazy" src={`${url}&view`} alt={d.name} />
                  </a>
                )}
                <a href={url}>Download {d.name}</a>
              </div>
            );
          })}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!file) return;
              const form = e.currentTarget;
              const params = new URLSearchParams({
                id: String(project),
                version: String(version),
                line: String(line),
                name: file.name,
                citation: citation.trim(),
              });
              if (await controls.change(`/document?${params}`, file)) {
                form.reset();
                pick(undefined);
                describe("");
                notify("Document attached.");
              } else notify("Attachment failed. Check the error above.");
            }}
          >
            <label>
              Resolved change
              <select value={line} onChange={(e) => choose(Number(e.target.value))}>
                {revision.changes.map((c) => (
                  <option key={c.line} value={c.line}>
                    {label(c.line)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Record citation or reference
              <input
                required
                maxLength={500}
                value={citation}
                onChange={(e) => describe(e.target.value)}
              />
            </label>
            <label>
              Document · JPEG, PNG or PDF up to 12 MiB
              <input
                type="file"
                required
                accept=".png,.jpeg,.jpg,.pdf"
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  notify("");
                }}
              />
            </label>
            <button type="submit" disabled={controls.busy || !file || !citation.trim()}>
              Attach document
            </button>{" "}
            {message}
          </form>
        </>
      )}
    </details>
  );
}
