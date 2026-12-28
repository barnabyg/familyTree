import { calendarText } from "./calendar.ts";
import { interval } from "./chronology.ts";
import { ImportError, parse, type Entry } from "./gedcom.ts";
import { editable, type Change } from "./history.ts";
import { omitted, repairs } from "./repairs.ts";

function fail(): never {
  throw new ImportError("Integrity check failed. No changes were saved.");
}

function qualifier(date: string) {
  return calendarText(date)
    .replace(/^ABOUT /, "ABT ")
    .replace(/^BEFORE /, "BEF ")
    .replace(/^AFTER /, "AFT ")
    .match(/^(ABT|CAL|EST|BEF|AFT) /)?.[1];
}

function content(entry: Entry) {
  return JSON.stringify(entry, (key, value) => (key === "line" ? undefined : value));
}

// Independently check each permitted difference, then compare the whole exported
// file record by record. Line numbers shift after an omission and are not data.
export function verifySafeExport(before: Entry[], changes: Change[], bytes: Uint8Array) {
  const actual = parse(bytes);
  if (!changes.length || actual.length !== before.length) fail();
  const edits = new Map(changes.map((c) => [c.line, c]));
  if (edits.size !== changes.length) fail();
  for (const [i, original] of before.entries()) {
    const record = original.tag === "INDI" ? structuredClone(original) : original;
    if (record.tag === "INDI") {
      const fields = editable([record]);
      const seen = new Set<string>();
      record.children = record.children.filter((event) => {
        if (!event.line || !["NAME", "BIRT", "DEAT"].includes(event.tag)) return true;
        const initial = content(event);
        for (const field of event.children) {
          if (!field.line || !fields.has(field.line)) continue;
          const change = edits.get(field.line);
          if (!change) continue;
          if (change.block || field.value !== change.before) fail();
          if (field.tag === "DATE") {
            const a = interval(field.value),
              b = interval(change.after);
            if (
              !a ||
              !b ||
              a.first !== b.first ||
              a.last !== b.last ||
              qualifier(field.value) !== qualifier(change.after)
            )
              fail();
          } else if (
            field.tag !== "PLAC" ||
            field.value.trim().replace(/ {2,}/g, " ") !== change.after
          )
            fail();
          field.value = change.after;
          edits.delete(field.line);
        }
        const key = content(event);
        const removal = edits.get(event.line);
        if (removal) {
          if (!removal.block || removal.after !== omitted || !seen.has(key)) fail();
          edits.delete(event.line);
          return false;
        }
        seen.add(initial);
        seen.add(key);
        return true;
      });
    }
    if (content(record) !== content(actual[i])) fail();
  }
  if (edits.size || repairs(actual).length) fail();
}
