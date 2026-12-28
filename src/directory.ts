import { calendarText, abbreviations as months } from "./calendar.ts";
import type { Entry } from "./gedcom.ts";

export function text(entry: Entry): string {
  return entry.children.reduce(
    (s, child) =>
      child.tag === "CONT" ? `${s}\n${text(child)}` : child.tag === "CONC" ? s + text(child) : s,
    entry.value,
  );
}
export function values(entry: Entry, tag: string) {
  return entry.children
    .filter((child) => child.tag === tag)
    .map(text)
    .filter(Boolean);
}
export function recordedName(name: Entry) {
  return (
    text(name).replaceAll("/", "").trim() ||
    [...values(name, "GIVN"), ...values(name, "SURN")].join(" ")
  );
}
export function names(person: Entry) {
  const variants = person.children
    .filter((child) => child.tag === "NAME")
    .flatMap((name) => {
      return [
        recordedName(name),
        ...values(name, "NICK"),
        ...values(name, "FONE"),
        ...values(name, "ROMN"),
      ].filter(Boolean);
    });
  return [...new Set(variants.length ? variants : ["Unnamed person"])];
}

const events: Record<string, string> = {
  BIRT: "Birth",
  BAPM: "Baptism",
  CHR: "Christening",
  CHRA: "Adult christening",
  ADOP: "Adoption",
  BARM: "Bar mitzvah",
  BASM: "Bat mitzvah",
  BLES: "Blessing",
  CENS: "Census",
  CONF: "Confirmation",
  CREM: "Cremation",
  DEAT: "Death",
  BURI: "Burial",
  EMIG: "Emigration",
  IMMI: "Immigration",
  FCOM: "First communion",
  GRAD: "Graduation",
  NATU: "Naturalisation",
  ORDN: "Ordination",
  PROB: "Probate",
  RETI: "Retirement",
  WILL: "Will",
  EVEN: "Event",
  FACT: "Fact",
  OCCU: "Occupation",
  RESI: "Residence",
  EDUC: "Education",
  RELI: "Religion",
  DSCR: "Description",
  PROP: "Property",
  TITL: "Title",
  NATI: "Nationality",
  MARR: "Marriage",
  DIV: "Divorce",
  DIVF: "Divorce filing",
  ANUL: "Annulment",
  ENGA: "Engagement",
  MARB: "Marriage banns",
  MARC: "Marriage contract",
  MARL: "Marriage licence",
  MARS: "Marriage settlement",
  _MILT: "Military service",
};
// Sort on the first written year, retaining GEDCOM qualifiers and ranges for display.
function dateOrder(date: string) {
  const parts = /(?:\b(\d{1,2}) +)?(?:\b([A-Z]{3}) +)?\b(\d{3,4})\b/.exec(calendarText(date));
  if (!parts) return Number.POSITIVE_INFINITY;
  return Number(parts[3]) * 10000 + (months.indexOf(parts[2]) + 1) * 100 + Number(parts[1] ?? 0);
}
export function normalise(input: string) {
  return input.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}
export function directory(records: Entry[]) {
  const byId = new Map(records.map((record) => [record.id, record]));
  function notes(record: Entry) {
    return values(record, "NOTE").map((value) => {
      const ref = byId.get(value);
      return ref?.tag === "NOTE" ? text(ref) : value;
    });
  }
  const memberships = new Map<string, Set<Entry>>();
  for (const family of records.filter((record) => record.tag === "FAM")) {
    for (const ref of family.children) {
      if (!["HUSB", "WIFE", "CHIL"].includes(ref.tag)) continue;
      const set = memberships.get(ref.value) ?? new Set<Entry>();
      set.add(family);
      memberships.set(ref.value, set);
    }
  }
  const people = records.filter((record) => record.tag === "INDI");
  const labels = new Map(people.map((person) => [person, names(person)]));
  return people.map((person, index) => {
    const id = person.id ?? `Person ${index + 1}`;
    const aliases = labels.get(person) ?? [];
    const preferred = new Map<string, Entry>();
    for (const tag of ["BIRT", "DEAT"]) {
      const marked = person.children.filter(
        (e) => e.tag === tag && values(e, "_HEARTH_PREF").includes("Y"),
      );
      if (marked.length === 1 && values(marked[0], "DATE").length === 1)
        preferred.set(tag, marked[0]);
    }
    const relatives = new Set<string>();
    const relativeIds = new Set<string>();
    const facts = [...person.children];
    const spouseFamilies = values(person, "FAMS");
    const childFamilies = values(person, "FAMC");
    const families = memberships.get(id) ?? new Set<Entry>();
    for (const ref of [...spouseFamilies, ...childFamilies]) {
      const family = byId.get(ref);
      if (family?.tag === "FAM") families.add(family);
    }
    for (const family of families) {
      const parents = [...values(family, "HUSB"), ...values(family, "WIFE")];
      const children = values(family, "CHIL");
      const partner = parents.includes(id) || spouseFamilies.includes(family.id ?? "");
      const child = children.includes(id) || childFamilies.includes(family.id ?? "");
      if (!partner && !child) continue;
      if (partner) facts.push(...family.children.filter((f) => Object.hasOwn(events, f.tag)));
      for (const member of [...parents, ...children]) {
        if (member === id) continue;
        const record = byId.get(member);
        if (record?.tag !== "INDI") continue;
        const relation = parents.includes(member)
          ? child
            ? "Parent"
            : "Partner"
          : child
            ? "Sibling"
            : "Child";
        relativeIds.add(member);
        relatives.add(`${relation} · ${labels.get(record)?.[0]}`);
      }
    }
    const timeline = facts
      .flatMap((fact, position) => {
        if (
          !Object.hasOwn(events, fact.tag) &&
          !(fact.tag.startsWith("_") && values(fact, "DATE").length)
        )
          return [];
        const dates = values(fact, "DATE");
        const detail = text(fact);
        return [
          {
            fact,
            preferred: preferred.get(fact.tag) === fact,
            alternative: preferred.has(fact.tag) && preferred.get(fact.tag) !== fact,
            position,
            tag: fact.tag,
            title: values(fact, "TYPE")[0] || events[fact.tag] || fact.tag,
            dates,
            order: dateOrder(dates[0] ?? ""),
            place: values(fact, "PLAC").join(" · "),
            detail: detail === "Y" ? "" : detail,
            notes: notes(fact),
          },
        ];
      })
      .sort((a, b) => a.order - b.order);
    const lifeDates = ["BIRT", "DEAT"]
      .flatMap((tag) => {
        const dates = timeline
          .filter((item) => item.tag === tag && !item.alternative)
          .flatMap((item) => item.dates);
        return dates.length ? [`${tag === "BIRT" ? "b." : "d."} ${dates.join(" / ")}`] : [];
      })
      .join(" · ");
    return {
      id,
      record: person,
      aliases,
      query: normalise(aliases.join(" ")),
      relativeIds,
      relatives: [...relatives],
      lifeDates,
      notes: notes(person),
      timeline,
    };
  });
}
export type Person = ReturnType<typeof directory>[number];
