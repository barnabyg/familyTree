import { calendarText, abbreviations as months } from "./calendar.ts";
import type { ParentLink } from "./ancestry.ts";
import { values, text, type Person } from "./directory.ts";

type Interval = { first: number; last: number };
const day = 86400000;

// UTC midnight keeps comparisons of whole calendar days independent of local DST.
function midnight(year: number, month: number, date: number) {
  return new Date(0).setUTCFullYear(year, month, date);
}
function precise(input: string): Interval | undefined {
  const match = /^(?:(?:(\d{1,2}) )?([A-Z]{3}) )?(\d{1,4})$/.exec(input);
  if (!match) return;
  const [, d, m, y] = match;
  const month = m ? months.indexOf(m) : 0;
  const year = Number(y);
  const date = Number(d ?? 1);
  if (!year || month < 0 || !date) return;
  const first = midnight(year, month, date);
  if (new Date(first).getUTCMonth() !== month) return;
  return { first, last: d ? first : midnight(year, m ? month + 1 : 12, 0) };
}

export function interval(input: string): Interval | undefined {
  const raw = calendarText(input);
  const range = /^BET (.+) AND (.+)$/.exec(raw) ?? /^FROM (.+) TO (.+)$/.exec(raw);
  if (range) {
    const start = precise(range[1]),
      end = precise(range[2]);
    if (start && end && start.first <= end.last) return { first: start.first, last: end.last };
    return;
  }
  const qualified = /^(ABT|ABOUT|EST|CAL|BEF|BEFORE|AFT|AFTER|FROM|TO) (.+)$/.exec(raw);
  if (!qualified) return precise(raw);
  const { 1: modifier, 2: value } = qualified;
  const bounds = precise(value);
  if (!bounds) return;
  const { first, last } = bounds;
  switch (modifier) {
    case "BEF":
    case "BEFORE":
      return { first: -Infinity, last: first - day };
    case "AFT":
    case "AFTER":
      return { first: last + day, last: Infinity };
    case "FROM":
      return { first, last: Infinity };
    case "TO":
      return { first: -Infinity, last };
    default:
      return {
        first: midnight(new Date(first).getUTCFullYear() - 2, 0, 1),
        last: midnight(new Date(last).getUTCFullYear() + 2, 11, 31),
      };
  }
}

function age(birth: number, at: number) {
  if (!Number.isFinite(birth) || !Number.isFinite(at)) return at - birth;
  const a = new Date(birth),
    b = new Date(at);
  const years = b.getUTCFullYear() - a.getUTCFullYear();
  return years - Number(midnight(b.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate()) > at);
}

function claims(person: Person, tag: string) {
  return person.timeline
    .filter((event) => !event.alternative && event.tag === tag)
    .flatMap((event) => {
      const references = event.fact.children
        .filter((c) => c.tag === "SOUR")
        .map((c) => [text(c), ...values(c, "PAGE")].join(" · "));
      return event.dates.map((date) => ({
        label: [
          person.aliases[0],
          person.id,
          tag === "BIRT" ? "birth" : "death",
          date,
          ...references,
        ].join(" · "),
        bounds: interval(date),
      }));
    });
}
type Claim = ReturnType<typeof claims>[number];
export type Finding = {
  subject: "birth" | "death" | "lifespan" | ParentLink;
  prompt: boolean;
  title: string;
  reason: string;
  left: string;
  right: string;
};
export type Report = {
  person: Person;
  birthConflict: boolean;
  findings: Finding[];
  unknown: { kind: "birth" | "death"; label: string }[];
};

export function audit(people: Person[], links: Map<string, ParentLink[]>) {
  const births = new Map(people.map((p) => [p.id, claims(p, "BIRT")]));
  return people.map((person): Report => {
    const born = births.get(person.id) ?? [];
    const died = claims(person, "DEAT");
    const findings = new Map<string, Finding>();
    function add(
      subject: Finding["subject"],
      title: string,
      reason: string,
      a: Claim,
      b: Claim,
      prompt = false,
    ) {
      const finding = { subject, prompt, title, reason, left: a.label, right: b.label };
      findings.set(JSON.stringify(finding), finding);
    }
    function disagreements(dates: Claim[], kind: "birth" | "death") {
      for (const [i, a] of dates.entries()) {
        for (const b of dates.slice(i + 1)) {
          if (
            a.bounds &&
            b.bounds &&
            (a.bounds.first > b.bounds.last || b.bounds.first > a.bounds.last)
          )
            add(kind, `Incompatible ${kind} dates`, "The possible dates do not overlap.", a, b);
        }
      }
    }
    disagreements(born, "birth");
    const birthConflict = findings.size > 0;
    disagreements(died, "death");
    for (const birth of born) {
      if (!birth.bounds) continue;
      for (const death of died) {
        if (death.bounds && birth.bounds.first > death.bounds.last)
          add(
            "lifespan",
            "Birth after death",
            "The earliest possible birth is after the latest possible death.",
            birth,
            death,
          );
      }
      for (const link of links.get(person.id) ?? []) {
        for (const parent of births.get(link.parentId) ?? []) {
          if (!parent.bounds) continue;
          const context = `Family ${link.family.id} · ${link.relationship}.`;
          if (parent.bounds.first > birth.bounds.last) {
            add(
              link,
              "Parent born after child",
              `${context} The earliest possible parent birth is after the latest possible child birth. Check the dates and relationship.`,
              parent,
              birth,
            );
          } else if (/^(birth|biological)$/i.test(link.relationship.trim())) {
            const youngest = age(parent.bounds.last, birth.bounds.first);
            const oldest = age(parent.bounds.first, birth.bounds.last);
            if (oldest < 12 || youngest > 60)
              add(
                link,
                "Review prompt · unusual parental age",
                `${context} Assuming biological parentage, every possible age for these dates is ${oldest < 12 ? "under 12" : "over 60"}. This alone does not establish an error.`,
                parent,
                birth,
                true,
              );
          }
        }
      }
    }
    return {
      person,
      birthConflict,
      findings: [...findings.values()],
      unknown: [
        ...born.filter((c) => !c.bounds).map((c) => ({ kind: "birth" as const, label: c.label })),
        ...died.filter((c) => !c.bounds).map((c) => ({ kind: "death" as const, label: c.label })),
      ],
    };
  });
}
