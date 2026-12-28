import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ImportError, parse } from "./gedcom.ts";
import { validateEntry } from "./journal.ts";
import { validateDecision } from "./reviews.ts";
import { parentLinks } from "./ancestry.ts";
import { directory } from "./directory.ts";
import { audit } from "./chronology.ts";
import { questions } from "./questions.ts";

export const backupLimit = 128 * 1024 * 1024;
const format = "Hearth";
function checksum(project: unknown) {
  return createHash("sha256").update(JSON.stringify(project)).digest("hex");
}

export function backup(db: DatabaseSync, id: number) {
  db.exec("BEGIN");
  try {
    const row = db.prepare("SELECT name,original FROM projects WHERE id=?").get(id);
    if (!row || !(row.original instanceof Uint8Array)) throw new ImportError("Unknown project.");
    // Local row IDs are not portable. Array order preserves the sequence even for tied timestamps.
    const project = {
      name: row.name,
      original: Buffer.from(row.original).toString("base64"),
      journal: db
        .prepare("SELECT question,entry FROM journal WHERE project=? ORDER BY id")
        .all(id)
        .map((r) => ({ question: r.question, entry: JSON.parse(String(r.entry)) })),
      reviews: db
        .prepare("SELECT question,recorded,decision FROM reviews WHERE project=? ORDER BY id")
        .all(id)
        .map((r) => ({
          question: r.question,
          recorded: r.recorded,
          decision: JSON.parse(String(r.decision)),
        })),
    };
    const file = Buffer.from(
      JSON.stringify({ format, version: 1, project, sha256: checksum(project) }),
    );
    if (file.length > backupLimit)
      throw new ImportError("The project exceeds the 128 MiB backup limit.");
    db.exec("COMMIT");
    return file;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function fields<K extends string>(value: unknown, keys: K[]): asserts value is Record<K, unknown> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== keys.length ||
    !keys.every((key) => Object.hasOwn(value, key))
  )
    throw new ImportError("Invalid backup fields.");
}

function readV1(value: unknown) {
  fields(value, ["name", "original", "journal", "reviews"]);
  const { name, original, journal, reviews } = value;
  if (
    typeof name !== "string" ||
    !name ||
    name.includes("\0") ||
    typeof original !== "string" ||
    !Array.isArray(journal) ||
    !Array.isArray(reviews)
  )
    throw new ImportError("Invalid backup project.");
  const bytes = Buffer.from(original, "base64");
  if (bytes.length > 32 * 1024 * 1024 || bytes.toString("base64") !== original)
    throw new ImportError("Invalid GEDCOM bytes.");
  const records = parse(bytes);
  const links = parentLinks(records);
  const reports = audit(directory(records), links);
  const ids = new Set(questions({ id: 0, name, records }, reports, links).map((q) => q.id));
  function question(id: unknown) {
    if (typeof id !== "string" || !ids.has(id)) throw new ImportError("Unknown research question.");
    return id;
  }
  return {
    name,
    bytes,
    journal: journal.map((item: unknown) => {
      fields(item, ["question", "entry"]);
      const entry = validateEntry(item.entry);
      fields(item.entry, Object.keys(entry));
      return { question: question(item.question), entry };
    }),
    reviews: reviews.map((item: unknown) => {
      fields(item, ["question", "recorded", "decision"]);
      const { recorded } = item;
      if (
        typeof recorded !== "string" ||
        !Number.isFinite(Date.parse(recorded)) ||
        new Date(recorded).toISOString() !== recorded
      )
        throw new ImportError("Invalid review timestamp.");
      const decision = validateDecision(item.decision);
      fields(item.decision, Object.keys(decision));
      return { question: question(item.question), recorded, decision };
    }),
  };
}

function decode(file: Buffer) {
  try {
    const data: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(file));
    if (!data || typeof data !== "object" || !("format" in data) || data.format !== format)
      throw new ImportError("Expected a Hearth backup.");
    if (!("version" in data) || data.version !== 1)
      throw new ImportError("Unsupported backup version.");
    fields(data, ["format", "version", "project", "sha256"]);
    if (data.sha256 !== checksum(data.project)) throw new ImportError("Backup checksum mismatch.");
    return readV1(data.project);
  } catch (error) {
    throw new ImportError(
      error instanceof ImportError
        ? `Cannot restore backup. ${error.message}`
        : "Invalid backup file.",
    );
  }
}

export function restore(db: DatabaseSync, file: Buffer, select: (id: number) => void) {
  const project = decode(file);
  db.exec("BEGIN IMMEDIATE");
  try {
    const id = Number(
      db.prepare("INSERT INTO projects(name,original) VALUES(?,?)").run(project.name, project.bytes)
        .lastInsertRowid,
    );
    const journal = db.prepare("INSERT INTO journal(project,question,entry) VALUES(?,?,?)");
    for (const row of project.journal) journal.run(id, row.question, JSON.stringify(row.entry));
    const review = db.prepare(
      "INSERT INTO reviews(project,question,recorded,decision) VALUES(?,?,?,?)",
    );
    for (const row of project.reviews)
      review.run(id, row.question, row.recorded, JSON.stringify(row.decision));
    select(id);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
