import type { DatabaseSync } from "node:sqlite";
import { ImportError } from "./gedcom.ts";

export const states = ["Open", "Deferred", "Resolved"] as const;
export const assessments = [
  "Unassessed",
  "Unsupported",
  "Tentative",
  "Supported",
  "Well supported",
  "Disputed",
  "Rejected",
] as const;
type Decision =
  { state: (typeof states)[number] } | { assessment: (typeof assessments)[number]; reason: string };
export type Review = { id: number; question: string; recorded: string; decision: Decision };

function validate(body: Buffer) {
  let input: unknown;
  try {
    input = JSON.parse(body.toString("utf8"));
  } catch {
    throw new ImportError("Invalid review request.");
  }
  if (
    !input ||
    typeof input !== "object" ||
    !("question" in input) ||
    typeof input.question !== "string" ||
    !input.question.trim()
  )
    throw new ImportError("Missing research question.");
  return { question: input.question, decision: validateDecision(input) };
}
export function validateDecision(input: unknown): Decision {
  if (!input || typeof input !== "object") throw new ImportError("Invalid review decision.");
  if ("state" in input) {
    const state = states.find((s) => s === input.state);
    if (state) return { state };
  } else if ("assessment" in input) {
    const assessment = assessments.find((a) => a === input.assessment);
    if (assessment) {
      if (!("reason" in input) || typeof input.reason !== "string" || !input.reason.trim())
        throw new ImportError("Give a reason for this conclusion.");
      return { assessment, reason: input.reason.trim() };
    }
  }
  throw new ImportError("Invalid review decision.");
}

// Store only the field that changed so reopening never overwrites a conclusion.
export function reviews(db: DatabaseSync, project: number, body?: Buffer): Review[] {
  if (!db.prepare("SELECT id FROM projects WHERE id=?").get(project))
    throw new ImportError("Unknown project.");
  if (body) {
    const { question, decision } = validate(body);
    db.prepare("INSERT INTO reviews(project,question,recorded,decision) VALUES(?,?,?,?)").run(
      project,
      question,
      new Date().toISOString(),
      JSON.stringify(decision),
    );
  }
  return db
    .prepare("SELECT id,question,recorded,decision FROM reviews WHERE project=? ORDER BY id DESC")
    .all(project)
    .map((row) => ({
      id: Number(row.id),
      question: String(row.question),
      recorded: String(row.recorded),
      decision: JSON.parse(String(row.decision)),
    }));
}
