import type { Trust } from "./trust.ts";
import { interval } from "./chronology.ts";
import { normalise } from "./directory.ts";
import { years, type Lead, type Lookup, type SearchResult } from "./leads.ts";
import { setTimeout as pause } from "node:timers/promises";

type RequestJson = (url: URL, signal: AbortSignal) => Promise<unknown>;
async function request(url: URL, signal: AbortSignal) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function field(v: unknown) {
  return typeof v === "string" ? v.trim() : "";
}
function wikiDate(raw: unknown) {
  const value = field(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return "";
  if (value.endsWith("-00-00")) return value.slice(0, 4);
  if (value.endsWith("-00")) {
    const m = Number(value.slice(5, 7));
    return m >= 1 && m <= 12
      ? new Date(`${value.slice(0, 8)}01`).toLocaleDateString("en-GB", {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })
      : "";
  }
  return interval(value) ? value : "";
}
function overlap(date: string, dates: string[]) {
  const b = interval(date);
  return dates.filter((d) => {
    const a = interval(d);
    return a && b && a.first <= b.last && b.first <= a.last;
  });
}
export function wikiMatches(data: unknown, q: Lookup): Lead[] {
  const result = Array.isArray(data) ? data[0] : null;
  if (!object(result) || String(result.status) !== "0" || !Array.isArray(result.matches))
    throw new Error("Invalid response");
  return result.matches.flatMap((row) => {
    if (!object(row) || String(row.IsLiving) !== "0") return [];
    const id = field(row.Name),
      born = wikiDate(row.BirthDate),
      died = wikiDate(row.DeathDate);
    if (!/^[\p{L}\p{M}_.’'-]+-\d+$/u.test(id) || !died || !born) return [];
    if (
      normalise(field(row.FirstName).split(/\s+/)[0]) !== normalise(q.first) ||
      normalise(field(row.LastNameAtBirth)) !== normalise(q.last)
    )
      return [];
    const dates = q.kind === "birth" ? q.births : q.deaths;
    const aligned = overlap(
      q.kind === "birth" ? died : born,
      q.kind === "birth" ? q.deaths : q.births,
    );
    if (!aligned.length) return [];
    const matches = overlap(q.kind === "birth" ? born : died, dates);
    const proposedYear = years([q.kind === "birth" ? born : died])[0];
    if (!matches.length && !years(dates).some((y) => Math.abs(y - proposedYear) <= 2)) return [];
    const comparison = matches.length
      ? `Compatible with ${matches.join(" / ")}`
      : "Different from all proposed dates";
    return [
      {
        title: `WikiTree · ${id}`,
        detail: [
          `Birth ${born}`,
          field(row.BirthLocation),
          `Death ${died}`,
          field(row.DeathLocation),
          comparison,
          "Check identity and profile sources.",
        ]
          .filter(Boolean)
          .join(" · "),
        url: `https://www.wikitree.com/wiki/${encodeURIComponent(id)}#Sources`,
      },
    ];
  });
}

export function profileReferences(data: unknown, q: Lookup, id: string): Lead[] {
  const record = Array.isArray(data) ? data[0] : undefined;
  if (!object(record) || record.Name !== id || typeof record.bio !== "string")
    throw new Error("Invalid biography");
  const leads = new Map<string, Lead>();
  const relevant =
    q.kind === "birth" ? /\b(births?|baptism|christening)\b/i : /\b(death[s]?|burial|probate)\b/i;
  for (const match of record.bio.matchAll(/<ref\b[^>]*>([\s\S]*?)<\/ref>/gi)) {
    const citation = match[1];
    if (!relevant.test(citation)) continue;
    const ark = /https?:\/\/(?:www\.)?familysearch\.org\/ark:\/61903\/1:1:([A-Z0-9-]+)/i.exec(
      citation,
    );
    if (ark) {
      const url = `https://www.familysearch.org/ark:/61903/1:1:${ark[1]}`;
      leads.set(url, {
        url,
        title: `FamilySearch · ${ark[1]}`,
        detail: `Referenced by WikiTree ${id}. Check the subject, event and date in the index. A free account may be needed.`,
      });
    }
    if (q.kind === "death" && citation.includes("https://probatesearch.service.gov.uk/")) {
      const url = "https://www.gov.uk/search-will-probate";
      leads.set(url, {
        url,
        title: "England and Wales probate search",
        detail: `WikiTree ${id} links to the probate search. Compare the death date in the calendar with the proposed dates. The grant date may be later.`,
      });
    }
  }
  return [...leads.values()].slice(0, 6);
}

export function gazetteMatches(data: unknown, q: Lookup): Lead[] {
  if (!object(data) || !Number.isFinite(Number(data["f:total"])))
    throw new Error("Invalid response");
  if (!Number(data["f:total"])) return [];
  const rows = Array.isArray(data.entry) ? data.entry : [data.entry];
  const deathYears = years(q.deaths);
  return rows.flatMap((row) => {
    if (!object(row)) throw new Error("Invalid record");
    const url = field(row.id),
      date = field(row.published).slice(0, 10);
    const text = field(row.content)
      .replace(/<[^>]*>/g, "")
      .replace(/&apos;|&#39;/g, "'")
      .replace(/\s+/g, " ");
    if (
      !/^https:\/\/www\.thegazette\.co\.uk\/[a-zA-Z0-9/_-]+$/.test(url) ||
      !deathYears.some(
        (year) => Number(date.slice(0, 4)) >= year && Number(date.slice(0, 4)) <= year + 2,
      )
    )
      return [];
    if (
      !normalise(text).includes(normalise(q.name)) ||
      !/(deceased|died|death|probate|trustee act|estate|executors?)/i.test(text)
    )
      return [];
    return [
      {
        title: `The Gazette · ${field(row.title)}`,
        detail: `Published ${date}. Name and estate terms on this page. Check the notice for the actual death date and address.`,
        url,
      },
    ];
  });
}

export async function* archiveSearch(
  queries: Lookup[],
  signal: AbortSignal,
  read: RequestJson = request,
  delay = 1200,
  trust: Trust = {},
  includeProbate = false,
) {
  const stopped = new Set<string>();
  let first = true;
  for (const q of queries) {
    if (signal.aborted) return;
    const result: SearchResult = { question: q.question, leads: [], errors: [] };
    async function run(source: string, url: URL, match: typeof wikiMatches) {
      if (stopped.has(source)) {
        result.errors.push(`${source} paused after a service error`);
        return;
      }
      if (!first) await pause(delay, undefined, { signal });
      first = false;
      try {
        result.leads.push(...match(await read(url, signal), q));
      } catch (error) {
        signal.throwIfAborted();
        const status = error instanceof Error ? error.message : "";
        if (["429", "403", "503"].includes(status)) stopped.add(source);
        result.errors.push(`${source} unavailable${/^\d{3}$/.test(status) ? ` (${status})` : ""}`);
      }
    }
    const birth = years(q.births),
      death = years(q.deaths);
    const window = birth.length ? birth : death;
    const year = Math.floor((Math.min(...window) + Math.max(...window)) / 2);
    const wiki = new URL("https://api.wikitree.com/api.php");
    wiki.search = new URLSearchParams({
      action: "searchPerson",
      appId: "HearthFamilyArchive",
      FirstName: q.first,
      LastName: q.last,
      [birth.length ? "BirthDate" : "DeathDate"]: `${year}-00-00`,
      dateSpread: String(Math.min(20, Math.max(3, Math.max(...window) - year + 1))),
      fields:
        "Name,FirstName,LastNameAtBirth,BirthDate,DeathDate,BirthLocation,DeathLocation,IsLiving",
      limit: "50",
    }).toString();
    if (trust.wiki?.rating !== "Excluded") await run("WikiTree", wiki, wikiMatches);
    for (const lead of result.leads.slice(0, 3)) {
      const id = lead.title.slice("WikiTree · ".length);
      const url = new URL("https://api.wikitree.com/api.php");
      url.search = new URLSearchParams({
        action: "getBio",
        appId: "HearthFamilyArchive",
        key: id,
      }).toString();
      await run("WikiTree", url, (data, query) => profileReferences(data, query, id));
    }
    if (trust.gazette?.rating !== "Excluded" && q.uk && q.kind === "death") {
      const gazette = new URL("https://www.thegazette.co.uk/all-notices/notice/data.json");
      gazette.search = new URLSearchParams({
        text: `"${q.name}"`,
        "start-publish-date": `${Math.min(...death)}-01-01`,
        "end-publish-date": `${Math.max(...death) + 2}-12-31`,
      }).toString();
      await run("The Gazette", gazette, gazetteMatches);
    }
    result.leads = result.leads.filter(
      (l) =>
        !(l.url?.startsWith("https://www.familysearch.org/") && trust.fs?.rating === "Excluded") &&
        !(l.url?.startsWith("https://www.gov.uk/") && trust.probate?.rating === "Excluded"),
    );
    if (
      includeProbate &&
      q.englandWales &&
      q.kind === "death" &&
      trust.probate?.rating !== "Excluded"
    ) {
      try {
        if (stopped.has("probate")) throw new Error();
        const { probate } = await import("./probate.ts");
        result.leads.push(...(await probate(q, signal)));
      } catch {
        signal.throwIfAborted();
        stopped.add("probate");
        result.errors.push(
          "Probate search unavailable. Check the government service and local Chromium or Edge installation.",
        );
      }
    }
    yield result;
  }
}
