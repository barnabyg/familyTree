import type { DatabaseSync } from "node:sqlite";
import { ImportError } from "./gedcom.ts";
import type { Revision } from "./history.ts";
import { validateTrust, type Trust } from "./trust.ts";

export function trustFor(db: DatabaseSync, id: number): Trust {
  const row = db.prepare("SELECT settings FROM trust WHERE project=?").get(id);
  return row ? validateTrust(JSON.parse(String(row.settings))) : {};
}
export function saveTrust(db: DatabaseSync, id: number, trust: Trust) {
  db.prepare("INSERT OR REPLACE INTO trust(project,settings) VALUES(?,?)").run(
    id,
    JSON.stringify(trust),
  );
}
export function documents(db: DatabaseSync, id: number) {
  return db
    .prepare(
      "SELECT id,version,line,name,citation,recorded FROM documents WHERE project=? ORDER BY id",
    )
    .all(id);
}
export function fileType(bytes: Uint8Array) {
  const b = Buffer.from(bytes);
  if (b.length > 12 * 1024 * 1024) throw new ImportError("Document exceeds 12 MiB.");
  if (b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if (b.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (b.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  throw new ImportError("Choose a PNG, JPEG or PDF document.");
}
export function validateDocument(history: Revision[], data: unknown) {
  if (!data || typeof data !== "object") throw new ImportError("Invalid document.");
  const { version, line, name, citation, recorded, content } = data as Record<string, unknown>;
  if (
    Object.keys(data).length !== 6 ||
    typeof version !== "number" ||
    !Number.isInteger(version) ||
    !history[version - 1]?.automatic ||
    !history[version - 1].changes.some((c) => c.line === line) ||
    typeof line !== "number" ||
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 255 ||
    /[\p{Cc}\\/]/u.test(name) ||
    typeof citation !== "string" ||
    !citation.trim() ||
    citation.length > 500 ||
    citation.includes("\0") ||
    typeof recorded !== "string" ||
    !Number.isFinite(Date.parse(recorded)) ||
    new Date(recorded).toISOString() !== recorded ||
    typeof content !== "string"
  )
    throw new ImportError("Invalid supporting document or change.");
  const bytes = Buffer.from(content, "base64");
  if (bytes.toString("base64") !== content) throw new ImportError("Invalid document bytes.");
  const type = fileType(bytes);
  const ext = type === "image/png" ? /\.png$/i : type === "image/jpeg" ? /\.jpe?g$/i : /\.pdf$/i;
  if (!ext.test(name)) throw new ImportError("File extension does not match document type.");
  return { version, line, name, citation, recorded, bytes };
}
export function storeDocument(
  db: DatabaseSync,
  id: number,
  d: ReturnType<typeof validateDocument>,
) {
  db.prepare(
    "INSERT INTO documents(project,version,line,name,citation,recorded,content) VALUES(?,?,?,?,?,?,?)",
  ).run(id, d.version, d.line, d.name, d.citation, d.recorded, d.bytes);
}
export function backupDocuments(db: DatabaseSync, id: number) {
  return documents(db, id).map(({ id: doc, ...meta }) => {
    if (!doc) throw new ImportError("Missing document.");
    const bytes = db
      .prepare("SELECT content FROM documents WHERE id=? AND project=?")
      .get(doc, id)?.content;
    if (!(bytes instanceof Uint8Array)) throw new ImportError("Missing document.");
    return { ...meta, content: Buffer.from(bytes).toString("base64") };
  });
}
