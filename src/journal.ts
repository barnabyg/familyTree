import { ImportError } from "./gedcom.ts";
import type { DatabaseSync } from "node:sqlite";

export type JournalEntry =
  | {
      kind: "search";
      collection: string;
      scope: string;
      date: string;
      outcome: "No matches" | "Possible matches" | "Record found" | "Inconclusive";
      notes: string;
    }
  | {
      kind: "evidence";
      reference: string;
      transcription: string;
      interpretation: string;
      stance: "Supports" | "Contradicts";
    };
export type SavedEntry = { id: number; entry: JournalEntry };

export function validateEntry(data: unknown): JournalEntry {
  if (!data || typeof data !== "object") throw new ImportError("Invalid journal entry.");
  function field(name: string, required = true) {
    const value = Reflect.get(data as object, name);
    if (typeof value !== "string" || (required && !value.trim()))
      throw new ImportError(`Please provide a valid ${name}.`);
    return value;
  }
  const kind = field("kind");
  if (kind === "search") {
    const date = field("date");
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      throw new ImportError("Invalid search date.");
    const outcome = field("outcome");
    if (
      outcome === "No matches" ||
      outcome === "Possible matches" ||
      outcome === "Record found" ||
      outcome === "Inconclusive"
    )
      return {
        kind,
        collection: field("collection"),
        scope: field("scope"),
        date,
        outcome,
        notes: field("notes", false),
      };
  }
  if (kind === "evidence") {
    const stance = field("stance");
    if (stance === "Supports" || stance === "Contradicts")
      return {
        kind,
        reference: field("reference"),
        transcription: field("transcription", false),
        interpretation: field("interpretation"),
        stance,
      };
  }
  throw new ImportError("Invalid journal entry.");
}

export function journal(db: DatabaseSync, id: number, body: Buffer): SavedEntry[] {
  let request: unknown;
  try {
    request = JSON.parse(body.toString("utf8"));
  } catch {
    throw new ImportError("Invalid journal request.");
  }
  if (
    !request ||
    typeof request !== "object" ||
    !("question" in request) ||
    typeof request.question !== "string" ||
    !request.question.trim()
  )
    throw new ImportError("Missing research question.");
  if (!db.prepare("SELECT id FROM projects WHERE id=?").get(id))
    throw new ImportError("Unknown project.");
  // A separate tab may have selected another project since this question opened.
  const { question } = request;
  if ("entry" in request) {
    const entry = validateEntry(request.entry);
    db.prepare("INSERT INTO journal(project,question,entry) VALUES(?,?,?)").run(
      id,
      question,
      JSON.stringify(entry),
    );
  }
  return db
    .prepare("SELECT id,entry FROM journal WHERE project=? AND question=? ORDER BY id DESC")
    .all(id, question)
    .map((row) => ({ id: Number(row.id), entry: JSON.parse(String(row.entry)) }));
}
