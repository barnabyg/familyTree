import { interval } from "./chronology.ts";
import { subjects, type Question } from "./questions.ts";

export const archives = {
  FreeREG: "https://www.freereg.org.uk/",
  FreeBMD: "https://www.freebmd.org.uk/",
  FreeCEN: "https://www.freecen.org.uk/",
};

const year = (value: number) => (Number.isFinite(value) ? new Date(value).getUTCFullYear() : value);
const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].join("; ");

export function planFor(question: Question) {
  const people = subjects(question);
  const death = question.kind === "death";
  const events = people.flatMap((person) =>
    person.timeline.filter(
      (event) => !event.alternative && event.tag === (death ? "DEAT" : "BIRT"),
    ),
  );
  const places = events.map((event) => event.place).filter(Boolean);
  const dates = events.flatMap((event) => event.dates);
  const ranges = dates.flatMap((date) => {
    const bounds = interval(date);
    return bounds ? [{ from: year(bounds.first), to: year(bounds.last) }] : [];
  });
  const windows = ranges.map(({ from, to }) => {
    if (!Number.isFinite(from)) return `Through ${to}`;
    if (!Number.isFinite(to)) return `From ${from}`;
    return from === to ? `${from - 1}–${to + 1}` : `${from}–${to}`;
  });
  const relatives = people.flatMap((person) => person.relatives);
  if (question.kind === "parent" && question.other)
    relatives.unshift(`Parent · ${question.other.aliases[0]}`);
  const terms = {
    Names: distinct(people.flatMap((person) => person.aliases)),
    "Date windows": distinct(windows),
    Places: distinct(places),
    Relatives: distinct(relatives),
  };
  const englandWales = places.some((place) =>
    /(?:^|[,·])\s*(England|Wales)\s*(?:$|[,·])/i.test(place),
  );
  const records = new Map<keyof typeof archives, string>();
  if (!ranges.length || ranges.some((range) => range.from <= 1837))
    records.set("FreeREG", death ? "Parish burials" : "Parish baptisms");
  if (!ranges.length || ranges.some((range) => range.to >= 1837))
    records.set("FreeBMD", death ? "Civil death index" : "Civil birth index");
  // Use a century as a search horizon when only one end of a lifespan is known.
  const censusYears = [1841, 1851, 1861, 1871, 1881, 1891, 1901, 1911];
  const plausible = people.some((person) => {
    const datesFor = (tag: string) =>
      person.timeline
        .filter((event) => !event.alternative && event.tag === tag)
        .flatMap((event) => event.dates.map(interval))
        .filter((b) => b !== undefined);
    const births = datesFor("BIRT");
    const deaths = datesFor("DEAT");
    return censusYears.some(
      (census) =>
        (!births.length ||
          births.some((b) => year(b.first) <= census && census <= year(b.last) + 100)) &&
        (!deaths.length ||
          deaths.some((d) => year(d.first) - 100 <= census && census <= year(d.last))),
    );
  });
  if (plausible) records.set("FreeCEN", "Census households");
  return {
    terms,
    englandWales,
    records,
    dates: distinct(dates),
    generic: death
      ? "Burial registers; death registrations; probate"
      : "Baptism registers; birth registrations; household returns",
  };
}
