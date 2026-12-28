import { normalise } from "./directory.ts";
import { years, type Lead, type Research } from "./leads.ts";

// Only search locally supplied rows. No form filling or requests to Free UK Genealogy.
export function matchTranscripts(cases: Research[], text: string, provider: string, file: string) {
  const hits = new Map<string, Lead[]>();
  const rows = text.split(/\r\n?|\n/);
  const wanted = new Map<string, { entry: Research; last: string; dates: number[] }[]>();
  for (const entry of cases) {
    const names = normalise(entry.name).split(/\s+/);
    if (names.length < 2) continue;
    const first = names[0];
    const bucket = wanted.get(first) ?? [];
    bucket.push({ entry, last: names[names.length - 1], dates: years(entry.dates) });
    wanted.set(first, bucket);
  }
  for (const [i, row] of rows.entries()) {
    if (row.length > 4096) continue;
    const tokens = new Set(normalise(row).split(/[^\p{L}\d'-]+/u));
    const dates = [...tokens].filter((t) => /^\d{4}$/.test(t)).map(Number);
    for (const token of tokens) {
      for (const { entry, last, dates: target } of wanted.get(token) ?? []) {
        if (!tokens.has(last) || !dates.some((y) => target.some((t) => Math.abs(t - y) <= 1)))
          continue;
        if (provider === "FreeBMD" && /\bmarriages?\b/i.test(row)) continue;
        if (
          (entry.kind === "birth" ? /\b(deaths?|burials?)\b/i : /\b(births?|baptisms?)\b/i).test(
            row,
          )
        )
          continue;
        const matches = hits.get(entry.question) ?? [];
        if (matches.length < 12)
          matches.push({ title: `${provider} · ${file} · Row ${i + 1}`, detail: row.trim() });
        hits.set(entry.question, matches);
      }
    }
  }
  return hits;
}
