import { policy, type Trust } from "./trust.ts";
import { interval } from "./chronology.ts";
import { normalise, type Person } from "./directory.ts";
import { evidenceIndex, eventLabel } from "./evidence.ts";
import type { Entry } from "./gedcom.ts";
import type { dateChoices } from "./dateChoices.ts";
import type { Report } from "./chronology.ts";

type Conflict = ReturnType<typeof dateChoices>[number];
export type Lead = { title: string; detail: string; url?: string; scan?: string };
export type SearchResult = { question: string; leads: Lead[]; errors: string[] };
export type Lookup = {
  question: string;
  first: string;
  last: string;
  name: string;
  births: string[];
  deaths: string[];
  kind: string;
  uk: boolean;
  englandWales?: boolean;
};
export type Research = {
  question: string;
  label: string;
  name: string;
  kind: string;
  dates: string[];
  local: Lead[];
  lookup?: Lookup;
};

export function years(dates: string[]) {
  return dates.flatMap((d) => {
    const b = interval(d);
    if (!b || !Number.isFinite(b.first) || !Number.isFinite(b.last)) return [];
    return [new Date(b.first).getUTCFullYear(), new Date(b.last).getUTCFullYear()];
  });
}

function lookup(person: Person, question: string, kind: string): Lookup | undefined {
  const dates = (tag: string) =>
    person.timeline.filter((e) => e.tag === tag && !e.alternative).flatMap((e) => e.dates);
  const deaths = dates("DEAT"),
    births = dates("BIRT");
  const end = years(deaths);
  if (
    !end.length ||
    end.length !== 2 * deaths.length ||
    Math.max(...end) > new Date().getUTCFullYear()
  )
    return;
  const recorded = person.record.children.find((e) => e.tag === "NAME")?.value ?? "";
  const match = /^([^/]+)\/([^/]+)\//.exec(recorded);
  if (!match) return;
  const first = match[1].trim().split(/\s+/)[0],
    last = match[2].trim();
  const valid = /^[\p{L}][\p{L}\p{M} ’'.-]{1,60}$/u;
  if (
    !valid.test(first) ||
    !valid.test(last) ||
    /^(unknown|private|living|unnamed|not known)$/i.test(first) ||
    /^(unknown|private|living|unnamed|not known)$/i.test(last)
  )
    return;
  const name = [match[1].trim(), last].join(" ");
  if (!valid.test(name)) return;
  const uk = person.timeline.some((e) =>
    /\b(England|Scotland|Wales|Northern Ireland|United Kingdom|UK)\b/i.test(e.place),
  );
  const englandWales = person.timeline.some((e) => /\b(England|Wales)\b/i.test(e.place));
  return { question, kind, name, first, last, births, deaths, uk, englandWales };
}

export function localResearch(
  records: Entry[],
  reports: Report[],
  conflicts: Conflict[],
  trust: Trust = {},
): Research[] {
  const index = evidenceIndex(records);
  const byId = new Map(reports.map((r) => [r.person.id, r.person]));
  return conflicts.flatMap((c) => {
    if (c.change) return [];
    const [kind, id] = JSON.parse(c.question);
    const person = byId.get(id);
    if (!person) return [];
    const birth = kind === "birth";
    const direct = new Set(c.ranked.flatMap((d) => d.refs.map((r) => r.key)));
    const local: Lead[] = [];
    const origins = person.record.children
      .filter((e) => e.tag === "SOUR")
      .map((citation) => ({ citation, scope: "Person record", direct: false }));
    for (const event of person.timeline) {
      if (event.tag === (birth ? "BIRT" : "DEAT")) continue;
      const citations = index.eventOrigins(event, false);
      origins.push(...citations);
      if (!(birth ? ["BAPM", "CHR", "CHRA"] : ["BURI", "CREM"]).includes(event.tag)) continue;
      const sources = index
        .references(citations)
        .map((r) => [r.title, r.locator].filter(Boolean).join(" · "));
      for (const date of event.dates) {
        const b = interval(date);
        if (!b) continue;
        const later = c.ranked
          .filter((d) => d.bounds && d.bounds.first > b.last)
          .map((d) => d.date);
        local.push({
          title: eventLabel(event),
          detail: [
            later.length
              ? `Check ${later.join(" / ")} — later than this ${birth ? "baptism or christening" : "burial or cremation"}.`
              : "A timing clue only. This is a separate event.",
            ...sources,
          ].join(" · "),
        });
      }
    }
    const relevant = birth
      ? /\b(births?|baptisms?|christenings?|registers?|census|school|draft|naturalization)\b/i
      : /\b(deaths?|burials?|probate|obituar\w*|cemetery|grave|funeral)\b/i;
    const seen = new Set<string>();
    for (const ref of index.references(origins)) {
      const rule = policy(trust, ref.title, ref.ref);
      if (
        !ref.source ||
        ref.tree ||
        rule.rating === "Excluded" ||
        direct.has(ref.key) ||
        (!relevant.test(ref.title) && !["FreeBMD", "FreeREG", "FreeCEN"].includes(rule.name))
      )
        continue;
      const detail = [ref.locator, ...new Set(ref.origins.map((o) => o.scope))]
        .filter(Boolean)
        .join(" · ");
      const key = normalise(`${ref.title} ${ref.locator}`);
      if (seen.has(key)) continue;
      seen.add(key);
      local.push({ title: ref.title, detail });
    }
    return [
      {
        question: c.question,
        label: c.label,
        name: person.aliases[0],
        kind,
        dates: c.ranked.map((d) => d.date),
        local,
        lookup: lookup(person, c.question, kind),
      },
    ];
  });
}
