import {
  saveTrust,
  trustFor,
  documents,
  fileType,
  storeDocument,
  validateDocument,
} from "./recordStore.ts";
import { validateTrust } from "./trust.ts";
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { backup, restore, backupLimit } from "./backup.ts";
import { reviews } from "./reviews.ts";
import { journal } from "./journal.ts";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { ImportError, parse, type Library } from "./gedcom.ts";
import { demo } from "./demo.ts";
import { archiveSearch } from "./archives.ts";
import { localResearch } from "./leads.ts";
import { dateChoices } from "./dateChoices.ts";
import { directory } from "./directory.ts";
import { parentLinks } from "./ancestry.ts";
import { audit } from "./chronology.ts";
import {
  exportVersion,
  historyFor,
  protectedQuestions,
  revise,
  workingRecords,
} from "./revisions.ts";

const folder = process.env.TREE_HOME || join(homedir(), ".hearth");
mkdirSync(folder, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(join(folder, "library.sqlite"));
db.exec(`CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY,name TEXT NOT NULL,original BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY,project INTEGER NOT NULL REFERENCES projects(id),question TEXT NOT NULL,entry TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS journal_by_question ON journal(project,question);
CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY,project INTEGER NOT NULL REFERENCES projects(id),question TEXT NOT NULL,recorded TEXT NOT NULL,decision TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS reviews_by_project ON reviews(project);
CREATE TABLE IF NOT EXISTS revisions(project INTEGER NOT NULL REFERENCES projects(id),version INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project,version));
CREATE TABLE IF NOT EXISTS trust(project INTEGER PRIMARY KEY REFERENCES projects(id), settings TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY, project INTEGER NOT NULL, version INTEGER NOT NULL, line INTEGER NOT NULL,name TEXT NOT NULL,citation TEXT NOT NULL,recorded TEXT NOT NULL,content BLOB NOT NULL,FOREIGN KEY(project,version) REFERENCES revisions(project,version));
CREATE TABLE IF NOT EXISTS selection(singleton INTEGER PRIMARY KEY CHECK(singleton=1),project INTEGER REFERENCES projects(id))`);
const selected = () =>
  db.prepare("SELECT projects.* FROM projects JOIN selection ON project=id").get() as
    | { id: number; name: string; original: Uint8Array }
    | undefined;
function select(id: number) {
  if (!db.prepare("SELECT id FROM projects WHERE id=?").get(id))
    throw new ImportError("Unknown project.");
  db.prepare("INSERT OR REPLACE INTO selection VALUES(1,?)").run(id);
}
function add(name: string, original: Buffer) {
  const existing = db.prepare("SELECT id FROM projects WHERE original=?").get(original);
  if (existing) return Number(existing.id);
  parse(original);
  const result = db.prepare("INSERT INTO projects(name,original) VALUES(?,?)").run(name, original);
  select(Number(result.lastInsertRowid));
}
if (process.argv.includes("--demo") && !selected()) add("Vale family · Demo", Buffer.from(demo));
const assets = new Map(
  [
    ["/app.js", "text/javascript"],
    ["/app.css", "text/css"],
  ].map(([path, type]) => [path, { type, data: readFileSync(`dist${path}`) }] as const),
);
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  const host = `127.0.0.1:${req.socket.localPort}`;
  if (
    req.headers.host !== host ||
    (req.method === "POST" && req.headers.origin !== `http://${host}`)
  ) {
    res.writeHead(403).end();
    return;
  }
  const url = URL.parse(req.url ?? "/", `http://${host}`);
  if (!url || url.origin !== `http://${host}`) {
    res.writeHead(400).end();
    return;
  }
  const asset = assets.get(url.pathname);
  if (asset) {
    res.writeHead(200, { "Content-Type": asset.type }).end(asset.data);
    return;
  }
  if (url.pathname === "/") {
    res
      .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
      .end(
        `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Hearth · Family archive</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script></html>`,
      );
    return;
  }
  res.setHeader("Content-Type", "application/json");
  try {
    if (req.method === "GET" && ["/original", "/version"].includes(url.pathname)) {
      const id = Number(url.searchParams.get("id"));
      const row = db.prepare("SELECT original FROM projects WHERE id=?").get(id);
      if (!(row?.original instanceof Uint8Array)) {
        res.writeHead(404).end();
        return;
      }
      const version =
        url.pathname === "/original" ? 0 : Number(url.searchParams.get("version") ?? -1);
      const bytes =
        version === 0 ? row.original : exportVersion(row.original, historyFor(db, id), version);
      res
        .writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${version ? `tree-${id}-v${version}` : `original-${id}`}.ged"`,
        })
        .end(bytes);
      return;
    }
    const projectId = Number(url.searchParams.get("id"));
    if (req.method === "GET" && url.pathname === "/document") {
      const row = db
        .prepare("SELECT name,content FROM documents WHERE project=? AND id=?")
        .get(projectId, Number(url.searchParams.get("file")));
      if (!(row?.content instanceof Uint8Array)) {
        res.writeHead(404).end();
        return;
      }
      const mime = fileType(row.content);
      const disposition =
        mime.startsWith("image/") && url.searchParams.has("view") ? "inline" : "attachment";
      res
        .writeHead(200, {
          "Content-Type": mime,
          "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(String(row.name)).replaceAll("'", "%27")}`,
        })
        .end(row.content);
      return;
    }
    if (req.method === "POST" && url.pathname === "/search-archives") {
      const original = db
        .prepare("SELECT original FROM projects WHERE id=?")
        .get(projectId)?.original;
      if (!(original instanceof Uint8Array)) throw new ImportError("Unknown project.");
      const history = historyFor(db, projectId);
      if (String(history.length) !== url.searchParams.get("base"))
        throw new ImportError("Reload the changed tree before searching.");
      const records = workingRecords(original, history);
      const reports = audit(directory(records), parentLinks(records));
      const trust = trustFor(db, projectId);
      const held = dateChoices(records, protectedQuestions(db, projectId), reports, trust);
      const lookups = localResearch(records, reports, held, trust).flatMap((r) =>
        r.lookup ? [r.lookup] : [],
      );
      const controller = new AbortController();
      res.on("close", () => controller.abort());
      res.writeHead(200, { "Content-Type": "application/x-ndjson" });
      res.flushHeaders();
      try {
        for await (const result of archiveSearch(
          lookups,
          AbortSignal.any([controller.signal, AbortSignal.timeout(1800000)]),
          undefined,
          1200,
          trust,
          true,
        )) {
          res.write(`${JSON.stringify(result)}\n`);
        }
        res.end();
      } catch {
        res.destroy();
      }
      return;
    }
    if (req.method === "GET" && url.pathname === "/backup") {
      const file = backup(db, projectId);
      res
        .writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="hearth-${projectId}.hearth"`,
        })
        .end(file);
      return;
    }
    if (req.method === "GET" && url.pathname === "/reviews") {
      res.end(JSON.stringify(reviews(db, projectId)));
      return;
    }
    let duplicate: number | undefined;
    if (
      req.method === "POST" &&
      ["/import", "/journal", "/reviews", "/restore", "/revise", "/trust", "/document"].includes(
        url.pathname,
      )
    ) {
      const parts: Buffer[] = [];
      const limit =
        url.pathname === "/restore"
          ? backupLimit
          : (url.pathname === "/document" ? 12 : 32) * 1024 * 1024;
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) throw new ImportError(`File exceeds ${limit / 1024 / 1024} MiB.`);
        parts.push(chunk);
      }
      if (url.pathname === "/reviews") {
        res.end(JSON.stringify(reviews(db, projectId, Buffer.concat(parts))));
        return;
      }
      if (url.pathname === "/journal") {
        res.end(JSON.stringify(journal(db, projectId, Buffer.concat(parts))));
        return;
      }
      if (url.pathname === "/document") {
        const history = historyFor(db, projectId);
        const data = {
          line: Number(url.searchParams.get("line")),
          version: Number(url.searchParams.get("version")),
          name: url.searchParams.get("name"),
          citation: url.searchParams.get("citation"),
          recorded: new Date().toISOString(),
          content: Buffer.concat(parts).toString("base64"),
        };
        const doc = validateDocument(history, data);
        if (
          backup(db, projectId).length + Buffer.byteLength(JSON.stringify(data)) + 256 >
          backupLimit
        )
          throw new ImportError("Adding this document would exceed the 128 MiB backup limit.");
        storeDocument(db, projectId, doc);
      } else if (url.pathname === "/trust") {
        let body: unknown;
        try {
          body = JSON.parse(Buffer.concat(parts).toString());
        } catch {
          throw new ImportError("Invalid register.");
        }
        if (!db.prepare("SELECT id FROM projects WHERE id=?").get(projectId))
          throw new ImportError("Unknown project.");
        saveTrust(db, projectId, validateTrust(body));
      } else if (url.pathname === "/revise") revise(db, projectId, Buffer.concat(parts));
      else if (url.pathname === "/restore") restore(db, Buffer.concat(parts), select);
      else duplicate = add(url.searchParams.get("name") || "Untitled", Buffer.concat(parts));
    } else if (req.method === "POST" && url.pathname === "/select")
      select(Number(url.searchParams.get("id")));
    else if (req.method !== "GET" || url.pathname !== "/library") {
      res.writeHead(404).end();
      return;
    }
    const row = ["/revise", "/trust", "/document"].includes(url.pathname)
      ? (db.prepare("SELECT * FROM projects WHERE id=?").get(projectId) as ReturnType<
          typeof selected
        >)
      : selected();
    const history = row ? historyFor(db, row.id) : [];
    const library: Library = {
      projects: db
        .prepare("SELECT id,name FROM projects ORDER BY id DESC")
        .all() as Library["projects"],
      current: row && {
        id: row.id,
        name: row.name,
        records: workingRecords(row.original, history),
        trust: trustFor(db, row.id),
        documents: documents(db, row.id) as import("./gedcom.ts").DocumentInfo[],
        protectedQuestions: protectedQuestions(db, row.id),
        history,
      },
      duplicate,
    };
    res.end(JSON.stringify(library));
  } catch (error) {
    const invalid = error instanceof ImportError;
    res
      .writeHead(invalid ? 400 : 500)
      .end(
        JSON.stringify({ error: invalid ? error.message : "Could not access the local project." }),
      );
  }
});
server.listen(Number(process.env.PORT ?? 4317), "127.0.0.1", () => {
  const address = server.address();
  if (address && typeof address !== "string") {
    const url = `http://127.0.0.1:${address.port}`;
    console.log(`Hearth running at ${url}`);
    if (process.platform === "win32" && process.argv.includes("--open")) {
      execFile("cmd.exe", ["/d", "/c", "start", url], (error) => {
        if (error) console.error(`Open ${url} in your browser.`);
      });
    }
    process.send?.(url);
  }
});
