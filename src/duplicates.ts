import { interval } from "./chronology.ts";
import { normalise, recordedName, values, type Person } from "./directory.ts";

function key(value: string) {
  return normalise(value).replace(/\s+/g, " ");
}
function candidate(person: Person) {
  const names = new Map<string, string>();
  for (const field of person.record.children) {
    if (field.tag !== "NAME") continue;
    const name = recordedName(field);
    if (key(name)) names.set(key(name), name);
  }
  const births = person.timeline
    .filter((event) => !event.alternative && event.tag === "BIRT")
    .flatMap((event) => {
      const places = values(event.fact, "PLAC").filter((place) => key(place));
      return event.dates.flatMap((date) => {
        const bounds = interval(date);
        return bounds ? [{ date, bounds, places }] : [];
      });
    });
  return { person, names, births };
}
type Candidate = ReturnType<typeof candidate>;
export type DuplicateFinding = {
  id: string;
  left: Person;
  right: Person;
  names: string[];
  dates: string[];
  birthplace?: string;
  relative?: Person;
};

function compare(
  a: Candidate,
  b: Candidate,
  people: Map<string, Person>,
  name: string,
): DuplicateFinding | undefined {
  const shared = [...a.person.relativeIds].find((id) => b.person.relativeIds.has(id));
  const relative = shared ? people.get(shared) : undefined;
  for (const x of a.births) {
    for (const y of b.births) {
      if (x.bounds.first > y.bounds.last || y.bounds.first > x.bounds.last) continue;
      const birthplace = x.places.find((p) => y.places.some((q) => key(p) === key(q)));
      if (!birthplace && !relative) continue;
      return {
        id: JSON.stringify(["duplicate", ...[a.person.id, b.person.id].sort()]),
        left: a.person,
        right: b.person,
        names: [a.names.get(name) ?? name, b.names.get(name) ?? name],
        dates: [x.date, y.date],
        birthplace,
        relative,
      };
    }
  }
}

// Compare each pair once, even if several recorded names coincide.
export function duplicateFindings(people: Person[]) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const byName = new Map<string, Candidate[]>();
  const findings: DuplicateFinding[] = [];
  for (const person of people) {
    const current = candidate(person);
    if (!current.births.length) continue;
    const checked = new Set<Candidate>();
    for (const name of current.names.keys()) {
      const matches = byName.get(name) ?? [];
      for (const prior of matches) {
        if (checked.has(prior)) continue;
        checked.add(prior);
        const finding = compare(prior, current, byId, name);
        if (finding) findings.push(finding);
      }
      matches.push(current);
      byName.set(name, matches);
    }
  }
  return findings;
}
