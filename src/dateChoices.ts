import { policy, type Trust } from "./trust.ts";
import { parentLinks } from "./ancestry.ts";
import { audit, interval, type Report } from "./chronology.ts";
import { directory, normalise, values } from "./directory.ts";
import { evidenceIndex, type Reference } from "./evidence.ts";
import { ImportError, type Entry } from "./gedcom.ts";
import type { Change } from "./history.ts";

export const unresolved = "No preferred date";
type Kind = "birth" | "death";

function strength(ref: Reference, kind: Kind) {
  const quality = ref.origins.flatMap((o) => values(o.citation, "QUAY"));
  const title = normalise(ref.title);
  if (ref.tree || quality.some((q) => q === "0" || q === "1")) return 0;
  if (!ref.source || !title || title === "untitled source") return 1;
  if (quality.length && quality.every((q) => q === "3")) return 4;
  const matches = kind === "birth" ? /\bbirths?\b/ : /\bdeaths?\b/;
  if (!matches.test(title)) return 1;
  if (/\b(index|indexes|indices|freebmd)\b/.test(title)) return 2;
  if (
    /\b(certificates?|registers?|records?|registrations?)\b/.test(title) &&
    !/\b(baptisms?|burials?|christenings?)\b/.test(title)
  )
    return 3;
  return 1;
}

export function dateChoices(
  records: Entry[],
  protectedQuestions: string[],
  reports = audit(directory(records), parentLinks(records)),
  trust: Trust | null = {},
) {
  const index = evidenceIndex(records);
  const protectedIds = new Set(protectedQuestions);
  const caution = new Set<string>();
  for (const report of reports)
    for (const finding of report.findings) {
      if (finding.subject === "lifespan") caution.add(report.person.id);
      if (typeof finding.subject === "object") {
        caution.add(report.person.id);
        caution.add(finding.subject.parentId);
      }
    }
  function assess(report: Report, kind: Kind) {
    const { person } = report;
    const tag = kind === "birth" ? "BIRT" : "DEAT";
    const events = person.timeline.filter((e) => e.tag === tag);
    const candidates = events.map((event) => {
      const refs = index.references(index.eventOrigins(event, true));
      const date = event.dates[0] ?? "";
      const bounds = interval(date);
      const line = event.fact.line;
      return { line, date, bounds, refs };
    });
    // Two pages of a source, or two records with the same title, cannot outvote a rival.
    const key = (r: Reference) => normalise(r.title).replace(/\s+/g, " ").trim();
    const ranked = candidates
      .map((c) => {
        const unique = c.refs.filter(
          (ref) =>
            !candidates.some(
              (other) =>
                other !== c && other.date !== c.date && other.refs.some((r) => key(r) === key(ref)),
            ),
        );
        const rankedRefs = unique
          .map((ref) => {
            const base = strength(ref, kind);
            const rule = trust ? policy(trust, ref.title, ref.ref) : undefined;
            const rank = !rule
              ? base
              : rule.rating === "Excluded" || rule.rating === "Lead only" || !rule.automatic
                ? 0
                : rule.rating === "Moderate"
                  ? Math.min(1, base)
                  : base;
            return { ref, rank };
          })
          .sort((a, b) => b.rank - a.rank);
        const best = rankedRefs[0];
        const rank = best?.rank ?? 0;
        const support = rankedRefs.find(
          (r) =>
            r.rank === 1 &&
            r.ref.source &&
            !/\bindex\b/i.test(r.ref.title) &&
            key(r.ref) !== key(best.ref) &&
            /\b(census|register|draft|baptism|burial|certificates?|obituary|marriage)\b/i.test(
              r.ref.title,
            ),
        );
        const exact = c.bounds && c.bounds.first === c.bounds.last;
        const eligible =
          (rank >= 3 &&
            c.bounds &&
            Number.isFinite(c.bounds.first) &&
            Number.isFinite(c.bounds.last)) ||
          (rank === 2 &&
            exact &&
            !!support &&
            !/freebmd|england.{0,10}wales/i.test(best.ref.title));
        const basis =
          rank === 4
            ? "High-quality citation (QUAY 3)"
            : rank === 3
              ? "Event-specific register, certificate or records"
              : rank === 2
                ? eligible
                  ? "Event index with corroborating record"
                  : "Index alone or uncertain precision"
                : rank === 1
                  ? "Indirect or unclassified evidence"
                  : "No distinct reliable citation";
        const sources = rankedRefs.map((r) => r.ref);
        if (rank === 2 && support)
          sources.splice(1, 0, ...sources.splice(sources.indexOf(support.ref), 1));
        return { ...c, rank, eligible, basis, sources };
      })
      .sort((a, b) => b.rank - a.rank);
    const [winner, runner] = ranked;
    const question = JSON.stringify([kind, person.id]);
    let hold = "";
    if (protectedIds.has(question)) hold = "Saved research or review";
    else if (caution.has(person.id)) hold = "Check family chronology first";
    else if (
      events.some(
        (e) => e.dates.length !== 1 || !e.fact.line || values(e.fact, "_HEARTH_PREF").length,
      ) ||
      ranked.some((c) => !c.bounds)
    )
      hold = "Missing, ambiguous or grouped dates";
    else if (ranked.some((c) => c.refs.some((r) => !r.source && (!r.ref || r.ref.startsWith("@")))))
      hold = "Unresolved citation";
    else if (!winner?.eligible || !runner || winner.rank <= runner.rank)
      hold = "No clear lead from strong evidence";
    else if (
      !ranked.some(
        (other) =>
          winner.bounds &&
          other.bounds &&
          (winner.bounds.first > other.bounds.last || winner.bounds.last < other.bounds.first),
      )
    )
      hold = "Leading date overlaps all alternatives";
    const label = `${person.aliases[0]} ${person.id} · ${kind === "birth" ? "Birth" : "Death"}`;
    const change: Change | undefined =
      !hold && winner?.line
        ? {
            preference: true,
            line: winner.line,
            before: unresolved,
            after: [
              label,
              winner.date,
              winner.basis,
              ...winner.sources
                .slice(0, 3)
                .map((r) => [r.title, r.locator].filter(Boolean).join(" · ")),
            ].join(" · "),
          }
        : undefined;
    return { label, question, ranked, hold, change };
  }
  return reports.flatMap((report) =>
    (["birth", "death"] as const)
      .filter((kind) => report.findings.some((f) => f.subject === kind))
      .map((kind) => assess(report, kind)),
  );
}

export function resolveDates(
  records: Entry[],
  protectedQuestions: string[],
  lines: unknown,
  trust: Trust | null = {},
) {
  if (!Array.isArray(lines) || !lines.length) throw new ImportError("No date choices selected.");
  const chosen = new Set(lines);
  const changes = dateChoices(records, protectedQuestions, undefined, trust).flatMap((c) =>
    c.change && chosen.has(c.change.line) ? [c.change] : [],
  );
  if (changes.length !== lines.length)
    throw new ImportError("Date choices have changed. Reload to review the evidence.");
  return changes;
}
