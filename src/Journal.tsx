import { useState, useEffect, type SubmitEvent } from "react";
import type { SavedEntry } from "./journal.ts";
import "./journal.css";

async function load(project: number, question: string, entry?: FormData): Promise<SavedEntry[]> {
  const response = await fetch(`/journal?id=${project}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, entry: entry && Object.fromEntries(entry) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function Journal({ project, question }: { project: number; question: string }) {
  const [entries, setEntries] = useState<SavedEntry[]>();
  const [error, fail] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    load(project, question)
      .then(setEntries)
      .catch(() => fail("Could not load this journal. Reopen the question to retry."));
  }, [project, question]);

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true);
    fail("");
    try {
      setEntries(await load(project, question, fields));
      form.reset();
      const details = form.closest("details");
      if (details) details.open = false;
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not save the entry.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="journal" aria-label="Research journal">
      <h3>Research journal</h3>
      {entries && (
        <>
          <details>
            <summary>Log a search</summary>
            <form onSubmit={save}>
              <fieldset disabled={saving}>
                <input type="hidden" name="kind" value="search" />
                <label>
                  Collection
                  <input required name="collection" placeholder="Archive or record set" />
                </label>
                <label>
                  Search scope
                  <textarea
                    required
                    name="scope"
                    placeholder="Names, dates, places and filters checked"
                  />
                </label>
                <label>
                  Search date
                  <input required type="date" defaultValue={today()} name="date" />
                </label>
                <label>
                  Outcome
                  <select required name="outcome" defaultValue="">
                    <option value="" disabled>
                      Choose an outcome
                    </option>
                    <option>No matches</option>
                    <option>Possible matches</option>
                    <option>Record found</option>
                    <option>Inconclusive</option>
                  </select>
                </label>
                <label>
                  Notes (optional)
                  <textarea name="notes" />
                </label>
                <button type="submit">Save search</button>
              </fieldset>
            </form>
          </details>
          <details>
            <summary>Add evidence</summary>
            <form onSubmit={save}>
              <fieldset disabled={saving}>
                <input type="hidden" name="kind" value="evidence" />
                <label>
                  Source reference
                  <input
                    required
                    name="reference"
                    placeholder="Collection, volume, page or local file"
                  />
                </label>
                <label>
                  Transcription (optional)
                  <textarea name="transcription" />
                </label>
                <label>
                  Interpretation
                  <textarea
                    required
                    name="interpretation"
                    placeholder="Which claim or date does this address, and why?"
                  />
                </label>
                <label>
                  Effect on the claim
                  <select name="stance" required defaultValue="">
                    <option value="" disabled>
                      Choose an effect
                    </option>
                    <option>Supports</option>
                    <option>Contradicts</option>
                  </select>
                </label>
                <button type="submit">Save evidence</button>
              </fieldset>
            </form>
          </details>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {entries?.length === 0 && <p>No searches or evidence recorded here yet.</p>}
      {entries?.map(({ id, entry }) => (
        <article key={id}>
          {entry.kind === "search" ? (
            <>
              <strong>
                {entry.date} · {entry.collection} · {entry.outcome}
              </strong>
              <p>Scope · {entry.scope}</p>
              {entry.notes && <p>Notes · {entry.notes}</p>}
            </>
          ) : (
            <>
              <strong>
                {entry.stance} · {entry.reference}
              </strong>
              {entry.transcription && <p>Transcription · {entry.transcription}</p>}
              <p>Interpretation · {entry.interpretation}</p>
            </>
          )}
        </article>
      ))}
    </section>
  );
}
