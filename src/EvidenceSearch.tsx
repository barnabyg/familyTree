import { collections, type Trust } from "./trust.ts";
import { matchTranscripts } from "./transcripts.ts";
import { useEffect, useRef, useState } from "react";
import type { Lead, Research, SearchResult } from "./leads.ts";

function SaveLead({ project, question, lead }: { project: number; question: string; lead: Lead }) {
  const [state, set] = useState("Save lead to journal");
  async function save() {
    set("Saving…");
    try {
      const response = await fetch(`/journal?id=${project}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          entry: {
            kind: "search",
            collection: lead.url ? "Public archive search" : "Local records",
            scope: lead.title,
            date: new Date().toISOString().slice(0, 10),
            outcome: "Possible matches",
            notes: [lead.detail, lead.url].filter(Boolean).join("\n"),
          },
        }),
      });
      if (!response.ok) throw new Error();
      set("Saved to journal");
    } catch {
      set("Retry saving lead");
    }
  }
  return (
    <button
      type="button"
      onClick={save}
      disabled={state === "Saving…" || state === "Saved to journal"}
    >
      {state}
    </button>
  );
}

export function EvidenceSearch({
  trust,
  project,
  version,
  research,
}: {
  project: number;
  version: number;
  trust: Trust;
  research: Research[];
}) {
  const [imported, setImported] = useState(new Map<string, Lead[]>());
  const [feedback, setFeedback] = useState("");
  const [results, setResults] = useState(new Map<string, SearchResult>());
  const [message, notify] = useState("");
  const [running, setRunning] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const eligible = research.filter((r) => r.lookup).length;
  const local = research.filter((r) => r.local.length).length;
  const matches = [...results.values()].filter((r) => r.leads.length).length;
  const failed = [...results.values()].filter((r) => r.errors.length).length;
  async function search() {
    const controller = new AbortController();
    active.current = controller;
    setRunning(true);
    notify("");
    setResults(new Map());
    try {
      const response = await fetch(`/search-archives?id=${project}&base=${version}`, {
        method: "POST",
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error();
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      const finished = new Set<string>();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const result: SearchResult = JSON.parse(line);
          finished.add(result.question);
          setResults((prev) => new Map(prev).set(result.question, result));
        }
      }
      notify(
        finished.size === eligible
          ? "Search complete."
          : "Incomplete search. Refresh to check the latest tree.",
      );
    } catch {
      notify(
        controller.signal.aborted
          ? "Search stopped."
          : "Search interrupted. Reload if your tree changed.",
      );
    } finally {
      setRunning(false);
    }
  }
  function priority(r: Research) {
    if (r.local.some((l) => l.detail.startsWith("Check "))) return 3;
    if (results.get(r.question)?.leads.length || imported.get(r.question)?.length) return 2;
    return r.local.length ? 1 : 0;
  }
  return (
    <section className="lead-search" aria-label="Additional evidence">
      <h3>Find additional evidence</h3>
      <p>
        Local scan · {local} of {research.length} conflicts have timing clues or other citations.
        These are leads to check, not proof.
      </p>
      <details>
        <summary>FreeBMD, FreeREG and FreeCEN · Search saved results</summary>
        <p>
          These sites require manual searches. Open a search page, then load your permitted CSV or
          text results here. Hearth checks each line for first name, surname and a relevant year on
          this computer.
        </p>
        {collections.map(
          (c) =>
            "url" in c &&
            trust[c.id]?.rating !== "Excluded" && (
              <label key={c.id}>
                <a href={c.url} target="_blank" rel="noreferrer">
                  {c.name}
                </a>{" "}
                · Match saved results
                <input
                  aria-label={`Match ${c.name} results`}
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (file.size > 2 * 1024 * 1024) {
                      setFeedback("Choose a file under 2 MiB.");
                      return;
                    }
                    try {
                      const hits = matchTranscripts(research, await file.text(), c.name, file.name);
                      setImported((prev) => {
                        const next = new Map(
                          [...prev].map(
                            ([id, items]) =>
                              [id, items.filter((l) => !l.title.startsWith(c.name))] as const,
                          ),
                        );
                        for (const [id, leads] of hits)
                          next.set(id, [...(next.get(id) ?? []), ...leads]);
                        return next;
                      });
                      setFeedback(`${c.name} · ${hits.size} conflicts with possible matches`);
                    } catch {
                      setFeedback("Unable to read the results file.");
                    }
                  }}
                />
              </label>
            ),
        )}
        <p>{feedback}</p>
      </details>
      {eligible > 0 && (
        <>
          <p>
            Search {eligible} {eligible === 1 ? "conflict" : "conflicts"} with recorded death dates.
            Send names and year ranges to WikiTree, The Gazette for UK deaths and government probate
            for deaths linked to England or Wales. Excluded providers are skipped. No GEDCOM upload.
            Check namesakes and follow links to original sources.
          </p>
          <button
            className="apply-safe"
            type="button"
            onClick={running ? () => active.current?.abort() : search}
          >
            {running ? "Stop search" : "Search free archives"}
          </button>
          <p>
            Keep this panel open while searching. Save useful leads to the research journal before
            leaving. No dates change.
          </p>
          {(running || message) && (
            <p role="status">
              {message} {results.size} of {eligible} searched · {matches} with online leads ·{" "}
              {failed} with service errors
            </p>
          )}
        </>
      )}
      <div className="lead-results">
        {[...research]
          .sort((a, b) => priority(b) - priority(a))
          .map((r) => {
            const result = results.get(r.question);
            const leads = [
              ...(result?.leads ?? []),
              ...(imported.get(r.question) ?? []),
              ...r.local,
            ];
            return (
              <details key={r.question}>
                <summary>
                  {r.label} · {priority(r) === 3 ? "Check chronology · " : ""}
                  {leads.length} {leads.length === 1 ? "lead" : "leads"}
                  {result?.leads.length ? " · Online match" : ""}
                  {result?.errors.length ? " · Search incomplete" : ""}
                </summary>
                <p>Proposed dates · {r.dates.join(" / ")}</p>
                {!r.lookup && (
                  <p>Online search skipped. A usable name and dated death are required.</p>
                )}
                {result?.errors.map((error) => (
                  <p key={error}>{error}</p>
                ))}
                {result && !result.errors.length && !result.leads.length && (
                  <p>No matching leads in the results checked.</p>
                )}
                {leads.map((lead) => (
                  <div key={`${lead.title} ${lead.detail}`}>
                    <strong>
                      {lead.url ? (
                        <a href={lead.url} target="_blank" rel="noreferrer">
                          {lead.title}
                        </a>
                      ) : (
                        lead.title
                      )}
                    </strong>
                    <p>{lead.detail}</p>
                    {lead.scan && (
                      <a download={`${lead.title}.png`} href={lead.scan}>
                        <img alt={lead.title} loading="lazy" src={lead.scan} />
                        Download calendar page
                      </a>
                    )}
                    <SaveLead project={project} question={r.question} lead={lead} />
                  </div>
                ))}
              </details>
            );
          })}
      </div>
    </section>
  );
}
