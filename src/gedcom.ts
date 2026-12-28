import type { Revision } from "./history.ts";
export type Entry = { tag: string; id?: string; value: string; children: Entry[]; line?: number };
export class ImportError extends Error {}
export function parse(bytes: Uint8Array): Entry[] {
  let input: string;
  try {
    input = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ImportError("Expected a UTF-8 GEDCOM.");
  }
  const ids = new Set<string>();
  const roots: Entry[] = [];
  const stack: Entry[] = [];
  for (const [i, line] of input.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue;
    const match = /^(\d{1,2}) (?:(@\S+@) )?([\w]+)(?: (.*))?$/u.exec(line);
    if (!match || Number(match[1]) > stack.length)
      throw new ImportError(`Invalid GEDCOM line ${i + 1}.`);
    const level = Number(match[1]);
    const entry: Entry = { id: match[2], tag: match[3], value: match[4] ?? "", children: [] };
    if (level === 2 && ["DATE", "PLAC"].includes(entry.tag)) entry.line = i + 1;
    if (level === 1 && ["NAME", "BIRT", "DEAT"].includes(entry.tag)) entry.line = i + 1;
    if (entry.id) {
      if (level !== 0 || !/^@[^@\s]+@$/.test(entry.id) || ids.has(entry.id))
        throw new ImportError(`Invalid or repeated identifier on GEDCOM line ${i + 1}.`);
      ids.add(entry.id);
    }
    if (
      level === 0 &&
      !entry.id &&
      ["INDI", "FAM", "OBJE", "SOUR", "REPO", "SUBM", "NOTE"].includes(entry.tag)
    )
      throw new ImportError(`Missing record identifier on GEDCOM line ${i + 1}.`);
    if (
      (entry.tag === "HEAD" && (roots.length || entry.id || entry.value)) ||
      roots.at(-1)?.tag === "TRLR" ||
      (entry.tag === "TRLR" && (level !== 0 || entry.id || entry.value))
    )
      throw new ImportError(`Invalid GEDCOM structure on line ${i + 1}.`);
    stack.length = level;
    (stack.at(-1)?.children ?? roots).push(entry);
    stack.push(entry);
  }
  const head = roots[0];
  const format = head?.children.find((e) => e.tag === "GEDC");
  if (
    head?.tag !== "HEAD" ||
    roots.at(-1)?.tag !== "TRLR" ||
    !format?.children.some((e) => e.tag === "VERS" && e.value === "5.5.1") ||
    !format.children.some((e) => e.tag === "FORM" && e.value === "LINEAGE-LINKED") ||
    !head.children.some((e) => e.tag === "CHAR" && e.value === "UTF-8")
  )
    throw new ImportError("Expected a complete UTF-8 LINEAGE-LINKED GEDCOM 5.5.1 file.");
  return roots;
}
export function counts(records: Entry[]) {
  const total = (tag: string) => records.filter((e) => e.tag === tag).length;
  let citations = 0,
    media = 0;
  function visit(e: Entry) {
    if (e.tag === "SOUR") citations++;
    if (e.tag === "OBJE") media++;
    e.children.forEach(visit);
  }
  for (const record of records) if (record.tag !== "HEAD") record.children.forEach(visit);
  return {
    Individuals: total("INDI"),
    Families: total("FAM"),
    Sources: total("SOUR"),
    Citations: citations,
    "Media references": media,
  };
}
export type Project = { id: number; name: string; records: Entry[] };
export type DocumentInfo = {
  id: number;
  version: number;
  line: number;
  name: string;
  citation: string;
  recorded: string;
};
export type Library = {
  projects: { id: number; name: string }[];
  current?: Project & {
    history: Revision[];
    protectedQuestions: string[];
    trust: import("./trust.ts").Trust;
    documents: DocumentInfo[];
  };
  duplicate?: number;
};
