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
  const [busy, wait] = useState(true);
  useEffect(() => {
    request("/library")
      .then(set)
      .catch((e) => fail(e.message))
      .finally(() => wait(false));
  }, []);
  async function change(path: string, file?: File) {
    wait(true);
    fail("");
    try {
      set(await request(path, file));
    } catch (e) {
      fail(e instanceof Error ? e.message : "Import failed.");
    } finally {
      wait(false);
    }
  }
  const { current, duplicate, projects } = library;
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
