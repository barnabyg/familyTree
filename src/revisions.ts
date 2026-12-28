import { trustFor } from "./recordStore.ts";
import { validateTrust } from "./trust.ts";
import { resolveDates, unresolved } from "./dateChoices.ts";
import type { DatabaseSync } from "node:sqlite";
import { ImportError, parse, type Entry } from "./gedcom.ts";
import { differences, editable, type Revision, type Change } from "./history.ts";
import { omitted, selectedRepairs, safePlan } from "./repairs.ts";
import { verifySafeExport } from "./integrity.ts";

export function protectedQuestions(db: DatabaseSync, id: number) {
  return db
    .prepare(
      "SELECT question FROM journal WHERE project=? UNION SELECT question FROM reviews WHERE project=?",
    )
    .all(id, id)
    .map((row) => String(row.question));
}

export function historyFor(db: DatabaseSync, id: number): Revision[] {
  return db
    .prepare("SELECT data FROM revisions WHERE project=? ORDER BY version")
    .all(id)
    .map((row) => JSON.parse(String(row.data)));
}
export function insertRevision(db: DatabaseSync, id: number, version: number, data: Revision) {
  db.prepare("INSERT INTO revisions(project,version,data) VALUES(?,?,?)").run(
    id,
    version,
    JSON.stringify(data),
  );
}

function validVersion(value: unknown, last: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= last;
}
function validReason(reason: unknown): reason is string {
  return (
    typeof reason === "string" &&
    !!reason.trim() &&
    reason.length <= 500 &&
    !reason.includes("\0") &&
    Buffer.from(reason).toString() === reason
  );
}
function validValue(value: unknown): value is string {
  return (
    typeof value === "string" &&
    !!value.trim() &&
    !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value) &&
    Buffer.byteLength(value) <= 240 &&
    Buffer.from(value).toString() === value
  );
}

export function workingRecords(original: Uint8Array, history: Revision[]) {
  const records = parse(original);
  if (history.length) {
    const fields = editable(records);
    const hidden = new Set<number>();
    const preferred = new Set<number>();
    for (const change of differences(history, 0, history.length)) {
      if (change.preference) {
        if (change.after !== unresolved) preferred.add(change.line);
        continue;
      }
      if (change.block) {
        if (change.after === omitted) hidden.add(change.line);
        continue;
      }
      const field = fields.get(change.line);
      if (!field || field.entry.value !== change.before)
        throw new ImportError("Revision does not match this GEDCOM.");
      field.entry.value = change.after;
    }
    if (preferred.size)
      for (const record of records)
        for (const event of record.children)
          if (event.line && preferred.has(event.line))
            event.children.unshift({ tag: "_HEARTH_PREF", value: "Y", children: [] });
    if (hidden.size)
      for (const record of records)
        record.children = record.children.filter((child) => !child.line || !hidden.has(child.line));
  }
  return records;
}

export function exportVersion(original: Uint8Array, history: Revision[], version: number) {
  if (!validVersion(version, history.length)) throw new ImportError("Unknown version.");
  const changes = differences(history, 0, version);
  if (!changes.length) return original;
  // Retain the BOM, mixed line endings, blank lines and all untouched content.
  const parts = Buffer.from(original)
    .toString()
    .split(/(\r\n?|\n)/);
  for (const { line, after, block, preference } of changes) {
    if (preference) {
      const i = (line - 1) * 2;
      if (after !== unresolved) parts[i] += `${parts[i + 1]}2 _HEARTH_PREF Y`;
      continue;
    }
    if (block) continue;
    const i = (line - 1) * 2;
    parts[i] = `${parts[i].split(" ", 2).join(" ")} ${after}`;
  }
  // Skip the repeated level-one entry and its descendants, retaining unrelated blank lines.
  for (const { line, block, after } of changes) {
    if (!block || after !== omitted) continue;
    const start = (line - 1) * 2;
    for (let i = start; i < parts.length; i += 2) {
      if (!parts[i].trim()) continue;
      if (i !== start && Number.parseInt(parts[i], 10) <= 1) break;
      parts[i] = "";
      parts[i + 1] = "";
    }
  }
  return Buffer.from(parts.join(""));
}

function restoreChanges(history: Revision[], target: unknown) {
  if (!validVersion(target, history.length - 1)) throw new ImportError("Unknown earlier version.");
  const changes = differences(history, history.length, target);
  if (!changes.length) throw new ImportError("These versions are identical.");
  return changes;
}

function verifyChoices(original: Uint8Array, history: Revision[], exported: Uint8Array) {
  const expected = workingRecords(original, history);
  const actual = parse(exported);
  function snapshot(entry: Entry) {
    return JSON.stringify(entry, (key, value) => (key === "line" ? undefined : value));
  }
  if (
    expected.length !== actual.length ||
    expected.some((e, i) => snapshot(e) !== snapshot(actual[i]))
  )
    throw new ImportError("Date export does not match the revision.");
}

// Rebuild every imported revision against the immutable file before creating a project.
export function validateHistory(
  bytes: Buffer,
  records: Entry[],
  input: unknown,
  visit: (records: Entry[]) => void,
  batches = false,
  allowSafe = false,
  allowDates = false,
  allowTrust = false,
) {
  if (!Array.isArray(input)) throw new ImportError("Invalid revision history.");
  const history: Revision[] = [];
  let fields = editable(records);
  let size = bytes.length;
  for (const item of input) {
    if (
      !item ||
      typeof item !== "object" ||
      Object.keys(item).length !==
        (batches && item.automatic === true
          ? (allowSafe && item.safe === true) || (allowDates && item.dates === true)
            ? allowTrust && item.dates === true && item.trust !== undefined
              ? 7
              : 6
            : 5
          : 4) ||
      !validReason(item.reason) ||
      typeof item.recorded !== "string" ||
      !Number.isFinite(Date.parse(item.recorded)) ||
      new Date(item.recorded).toISOString() !== item.recorded ||
      !Array.isArray(item.changes)
    )
      throw new ImportError("Invalid revision.");
    const { recorded, reason, restored, changes } = item;
    const automatic = batches && item.automatic === true;
    const safe = automatic && allowSafe && item.safe === true;
    const dates = automatic && allowDates && item.dates === true;
    const trust =
      dates && allowTrust && item.trust !== undefined ? validateTrust(item.trust) : null;
    if (automatic && restored !== null) throw new ImportError("Invalid automatic revision.");
    if (restored === null && !automatic) {
      if (changes.length !== 1 || !validValue(changes[0]?.after))
        throw new ImportError("Invalid edit.");
    } else {
      const expected = dates
        ? resolveDates(
            records,
            [],
            changes.map((change: Change) => change?.line),
            trust,
          )
        : safe
          ? safePlan(records).map((r) => r.change)
          : automatic
            ? selectedRepairs(
                records,
                changes.map((change: Change) => change?.line),
              )
            : restoreChanges(history, restored);
      if (
        expected.length !== changes.length ||
        expected.some(
          (c, i) =>
            c.line !== changes[i]?.line ||
            c.after !== changes[i]?.after ||
            c.before !== changes[i]?.before ||
            Object.keys(c).length !== Object.keys(changes[i]).length ||
            c.preference !== changes[i]?.preference ||
            c.block !== changes[i]?.block,
        )
      )
        throw new ImportError("Invalid repair or restoration.");
    }
    if (automatic || restored !== null) {
      history.push({
        ...(trust ? { trust } : {}),
        recorded,
        reason,
        restored,
        changes,
        ...(automatic ? { automatic: true as const } : {}),
        ...(dates ? { dates: true as const } : {}),
        ...(safe ? { safe: true as const } : {}),
      });
      const exported = exportVersion(bytes, history, history.length);
      if (dates) verifyChoices(bytes, history, exported);
      if (safe) verifySafeExport(records, changes, exported);
      records = workingRecords(bytes, history);
      fields = editable(records);
      size = exported.length;
      if (size > 32 * 1024 * 1024) throw new ImportError("Version exceeds 32 MiB.");
      visit(records);
      continue;
    }
    for (const change of changes) {
      const entry = fields.get(change?.line)?.entry;
      if (
        !entry ||
        Object.keys(change).length !== 3 ||
        entry.value !== change.before ||
        change.before === change.after
      )
        throw new ImportError("Invalid revision change.");
      size += Buffer.byteLength(change.after) - Buffer.byteLength(change.before);
      entry.value = change.after;
    }
    if (size > 32 * 1024 * 1024) throw new ImportError("Version exceeds 32 MiB.");
    history.push({ recorded, reason, restored, changes });
    visit(records);
  }
  return history;
}

export function revise(db: DatabaseSync, id: number, body: Buffer) {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(body.toString());
  } catch {
    throw new ImportError("Invalid revision request.");
  }
  if (!data || !validReason(data.reason)) throw new ImportError("Give a reason for this revision.");
  db.exec("BEGIN IMMEDIATE");
  try {
    const original = db.prepare("SELECT original FROM projects WHERE id=?").get(id)?.original;
    if (!(original instanceof Uint8Array)) throw new ImportError("Unknown project.");
    const history = historyFor(db, id);
    if (data.base !== history.length)
      throw new ImportError("This tree has changed. Reload before saving.");
    const restored = data.restored ?? null;
    if (restored !== null && typeof restored !== "number")
      throw new ImportError("Invalid version.");
    let changes: Change[];
    const safe = data.safe === true;
    const dates = "dateLines" in data;
    const trust = trustFor(db, id);
    if (dates && JSON.stringify(data.trust) !== JSON.stringify(trust))
      throw new ImportError("Source settings changed. Reload before resolving dates.");
    if (dates && (safe || "repairs" in data)) throw new ImportError("Choose one revision type.");
    const automatic = dates || safe || "repairs" in data;
    const before = safe ? workingRecords(original, history) : undefined;
    if (automatic) {
      if (restored !== null) throw new ImportError("Invalid repair request.");
      changes = dates
        ? resolveDates(
            workingRecords(original, history),
            protectedQuestions(db, id),
            data.dateLines,
            trust,
          )
        : before
          ? safePlan(before).map((r) => r.change)
          : selectedRepairs(workingRecords(original, history), data.repairs);
      if (!changes.length) throw new ImportError("No safe fixes remain.");
    } else if (restored !== null) changes = restoreChanges(history, restored);
    else {
      if (typeof data.line !== "number") throw new ImportError("Invalid field.");
      const entry = editable(workingRecords(original, history)).get(data.line)?.entry;
      if (!entry || !validValue(data.value) || entry.value === data.value)
        throw new ImportError("Enter a different single-line value (up to 240 UTF-8 bytes).");
      changes = [{ line: data.line, before: entry.value, after: data.value }];
    }
    const revision: Revision = {
      ...(dates ? { dates: true as const, trust } : {}),
      ...(safe ? { safe: true as const } : {}),
      ...(automatic ? { automatic: true as const } : {}),
      recorded: new Date().toISOString(),
      reason: data.reason.trim(),
      restored,
      changes,
    };
    history.push(revision);
    const exported = exportVersion(original, history, history.length);
    if (exported.length > 32 * 1024 * 1024) throw new ImportError("Version exceeds 32 MiB.");
    if (dates) verifyChoices(original, history, exported);
    if (before) verifySafeExport(before, changes, exported);
    insertRevision(db, id, history.length, revision);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
