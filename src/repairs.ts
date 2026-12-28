import { calendarText } from "./calendar.ts";
import { interval } from "./chronology.ts";
import { names } from "./directory.ts";
import { ImportError, type Entry } from "./gedcom.ts";
import { editable, type Change } from "./history.ts";

export const omitted = "Omitted";
export type Repair = { label: string; rule: string; change: Change };

function formatDate(value: string) {
  // Limit conversion to familiar Gregorian forms. Never infer precision from a source title.
  if (!/^[a-zA-Z0-9., /-]+$/.test(value)) return;
  const formatted = calendarText(value)
    .replace(/^ABOUT /, "ABT ")
    .replace(/^BEFORE /, "BEF ")
    .replace(/^AFTER /, "AFT ");
  if (!/^(?:(?:ABT|EST|CAL|BEF|AFT) )?(?:(?:\d{1,2} )?[A-Z]{3} )?\d{4}$/.test(formatted)) return;
  const before = interval(value),
    after = interval(formatted);
  if (
    before &&
    after &&
    before.first === after.first &&
    before.last === after.last &&
    formatted !== value
  )
    return formatted;
}

export function repairs(records: Entry[]) {
  const result: Repair[] = [];
  const fields = editable(records);
  for (const person of records) {
    if (person.tag !== "INDI" || !person.id) continue;
    const seen = new Map<string, number>();
    for (const event of person.children) {
      if (!event.line || !["BIRT", "DEAT", "NAME"].includes(event.tag)) continue;
      const key = JSON.stringify(event, (k, v) => (k === "line" ? undefined : v));
      const first = seen.get(key);
      if (first !== undefined) {
        const label = `${names(person)[0]} ${person.id} · ${event.tag} · Line ${event.line}`;
        const detail = [
          event.value,
          ...event.children.filter((c) => ["DATE", "PLAC"].includes(c.tag)).map((c) => c.value),
        ]
          .filter(Boolean)
          .join(" · ");
        result.push({
          label,
          rule: `Exact repeat including all subfields. Keep line ${first}.`,
          change: {
            block: true,
            line: event.line,
            before: `${label} · ${detail || "Repeated entry"}`,
            after: omitted,
          },
        });
        continue;
      }
      seen.set(key, event.line);
      for (const entry of event.children) {
        if (!entry.line) continue;
        const field = fields.get(entry.line);
        if (!field) continue;
        const before = entry.value;
        const after =
          entry.tag === "DATE" ? formatDate(before) : before.trim().replace(/ {2,}/g, " ");
        if (
          after &&
          after !== before &&
          new TextEncoder().encode(after).length <= 240 &&
          !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(after)
        ) {
          result.push({
            label: field.label,
            rule:
              entry.tag === "DATE"
                ? "Standardise date spelling and layout"
                : "Remove extra spaces in place",
            change: { line: entry.line, before, after },
          });
        }
      }
    }
  }
  return result;
}

export function selectedRepairs(records: Entry[], lines: unknown) {
  if (!Array.isArray(lines) || !lines.length) throw new ImportError("Select at least one repair.");
  const selected = new Set(lines);
  const changes = repairs(records)
    .filter((r) => selected.has(r.change.line))
    .map((r) => r.change);
  if (changes.length !== lines.length)
    throw new ImportError("Invalid or outdated repair selection.");
  return changes;
}

// Formatting may expose another exact repeat. Simulate all passes on a private
// copy, retaining original line numbers for history, export and rollback.
export function safePlan(records: Entry[], first = repairs(records)) {
  const plan: Repair[] = [];
  if (!first.length) return plan;
  const people = structuredClone(records.filter((r) => r.tag === "INDI"));
  const fields = editable(people);
  const touched = new Set<number>();
  let batch = first;
  while (batch.length) {
    const hidden = new Set<number>();
    for (const repair of batch) {
      const { line, after, block } = repair.change;
      if (touched.has(line)) throw new ImportError("Repair scan did not converge.");
      touched.add(line);
      if (block) hidden.add(line);
      else {
        const field = fields.get(line);
        if (!field) throw new ImportError("Missing repair field.");
        field.entry.value = after;
      }
      plan.push(repair);
    }
    if (hidden.size)
      for (const person of people)
        person.children = person.children.filter((e) => !e.line || !hidden.has(e.line));
    batch = repairs(people);
  }
  return plan;
}
