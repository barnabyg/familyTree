import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
import { counts, type Library } from "./gedcom.ts";
import { Diagnostics } from "./Diagnostics.tsx";
import { People } from "./People.tsx";
import "./app.css";
async function request(path: string, body?: File): Promise<Library> {
  const response = await fetch(path, { method: path === "/library" ? "GET" : "POST", body });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function App() {
  const [library, set] = useState<Library>({ projects: [] });
  const [error, fail] = useState("");
  const [restored, setRestored] = useState(false);
  const [busy, wait] = useState(true);
  useEffect(() => {
    request("/library")
      .then(set)
      .catch((e) => fail(e.message))
      .finally(() => wait(false));
  }, []);
  async function change(path: string, file?: File) {
    setRestored(false);
    wait(true);
    fail("");
    try {
      set(await request(path, file));
      setRestored(path === "/restore");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Import failed.");
    } finally {
      wait(false);
    }
  }
  const { current, duplicate, projects } = library;
  async function download(id: number) {
    wait(true);
    fail("");
    setRestored(false);
    try {
      const response = await fetch(`/backup?id=${id}`);
      if (!response.ok) throw new Error((await response.json()).error);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = `hearth-${id}-${new Date().toISOString().slice(0, 10)}.hearth`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not download backup.");
    } finally {
      wait(false);
    }
  }
  const open = (id: number) => change(`/select?id=${id}`);
  return (
    <>
      <header>
        <strong>
          <span aria-hidden="true">✳</span> Hearth
        </strong>
        <small>● &nbsp; Local archive</small>
      </header>
      <main>
        <div className="toolbar">
          <div>
            <label htmlFor="library">Project library</label>
            <select
              id="library"
              disabled={busy || !current}
              value={current?.id ?? ""}
              onChange={(e) => open(Number(e.target.value))}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.id}
                </option>
              ))}
            </select>
          </div>
          <div className="project-actions">
            {current && (
              <button type="button" disabled={busy} onClick={() => download(current.id)}>
                Download backup
              </button>
            )}
            <label className="upload restore">
              Restore backup
              <input
                type="file"
                accept=".hearth,.json"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) change("/restore", file);
                  e.target.value = "";
                }}
              />
            </label>
            <label className="upload">
              ＋ Import GEDCOM
              <input
                type="file"
                accept=".ged,.gedcom"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) change(`/import?name=${encodeURIComponent(file.name)}`, file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>
        <p className="backup-note">
          Backups include the original GEDCOM, journal and review history. Keep this unencrypted
          file safe. Restoring creates a separate project.
        </p>
        {restored && current && (
          <p role="status">
            Restored as {current.name} · {current.id}. Your other projects are unchanged.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {duplicate && (
          <p role="status">
            Already imported as {projects.find((p) => p.id === duplicate)?.name}.{" "}
            <button type="button" disabled={busy} onClick={() => open(duplicate)}>
              Reopen project
            </button>
          </p>
        )}
        {current ? (
          <article key={current.id}>
            <h1>{current.name}</h1>
            <dl className="counts">
              {Object.entries(counts(current.records)).map(([label, count]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{count.toLocaleString()}</dd>
                </div>
              ))}
            </dl>
            <Diagnostics project={current} />
            <People project={current} />
          </article>
        ) : (
          !busy && (
            <>
              <h1>Start your family archive</h1>
              <p>Import a UTF-8 GEDCOM 5.5.1 file. Your tree stays on this computer.</p>
            </>
          )
        )}
      </main>
    </>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
