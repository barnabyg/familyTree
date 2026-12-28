import { ImportError } from "./gedcom.ts";

export const levels = [
  "Very high",
  "High",
  "Moderate",
  "Lead only",
  "Excluded",
  "Unrated",
] as const;
export type Policy = { rating: (typeof levels)[number]; automatic: boolean };
export type Trust = Record<string, Policy>;
export const collections = [
  {
    id: "gro",
    name: "General Register Office",
    collection: "Certificates",
    rating: "Very high",
    automatic: true,
    match: /general register office|\bGRO\b/i,
    note: "Check the event, informant and identity.",
  },
  {
    id: "bmd",
    name: "FreeBMD",
    collection: "Civil registration index",
    rating: "High",
    automatic: false,
    match: /free\s*bmd/i,
    note: "A registration quarter does not establish the event date.",
    url: "https://www.freebmd.org.uk/search",
  },
  {
    id: "reg",
    name: "FreeREG",
    collection: "Parish registers",
    rating: "High",
    automatic: false,
    match: /free\s*reg\b/i,
    note: "A baptism or burial is a different event.",
    url: "https://www.freereg.org.uk/search_queries/new",
  },
  {
    id: "cen",
    name: "FreeCEN",
    collection: "Census returns",
    rating: "High",
    automatic: false,
    match: /free\s*cen\b/i,
    note: "A reported age is approximate.",
    url: "https://www.freecen.org.uk/search_queries/new",
  },
  {
    id: "probate",
    name: "Government probate",
    collection: "England and Wales calendar",
    rating: "High",
    automatic: true,
    match: /probate (calendar|search|registry)|probatesearch\.service\.gov\.uk/i,
    note: "Distinguish the date of death from the grant date.",
  },
  {
    id: "gazette",
    name: "The Gazette",
    collection: "Notices",
    rating: "High",
    automatic: false,
    match: /\bgazette\b/i,
    note: "Publication and death dates differ.",
  },
  {
    id: "tree",
    name: "FamilySearch",
    collection: "Family Tree",
    rating: "Lead only",
    automatic: false,
    match: /familysearch.*(?:family tree|genealogies)/i,
    note: "Contributed profiles can share errors.",
  },
  {
    id: "fs",
    name: "FamilySearch",
    collection: "Historical records",
    rating: "High",
    automatic: true,
    match: /familysearch/i,
    note: "Distinguish the index from the image.",
  },
  {
    id: "wiki",
    name: "WikiTree",
    collection: "Community profiles",
    rating: "Lead only",
    automatic: false,
    match: /wikitree/i,
    note: "Follow citations to the underlying record.",
  },
  {
    id: "other",
    name: "Other sources",
    collection: "Unrecognised title",
    rating: "Unrated",
    automatic: true,
    match: /.*/,
    note: "Use event citation rules unless overridden below.",
  },
] as const;

export function policy(trust: Trust, title: string, ref = "") {
  const collection =
    collections.find((c) => c.match.test(title)) ?? collections[collections.length - 1];
  const setting = trust[ref] ?? trust[collection.id] ?? collection;
  return { name: collection.name, rating: setting.rating, automatic: setting.automatic };
}
export function validateTrust(value: unknown): Trust {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ImportError("Invalid source register.");
  const settings: Trust = {};
  for (const [id, item] of Object.entries(value)) {
    if (
      (!collections.some((c) => c.id === id) && !/^@[^@\s]+@$/.test(id)) ||
      !item ||
      typeof item !== "object" ||
      Object.keys(item).length !== 2 ||
      !levels.includes(item.rating) ||
      typeof item.automatic !== "boolean"
    )
      throw new ImportError("Invalid source rating.");
    settings[id] = { rating: item.rating, automatic: item.automatic };
  }
  return settings;
}
