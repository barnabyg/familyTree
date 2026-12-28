import type { Entry, Project } from "./gedcom.ts";
import "./diagnostics.css";

const knownTags = new Set(
  `_HEARTH_PREF HEAD GEDC VERS CHAR FORM SOUR SUBM TRLR FILE DATE TIME CORP ADDR PHON WWW
INDI FAM FAMC FAMS HUSB WIFE CHIL OBJE REPO NOTE CONT CONC AUTH ABBR CALN TITL PAGE PUBL DATA TEXT RIN
NAME GIVN SURN SEX PLAC TYPE PEDI _FREL _MREL SPFX NPFX NSFX NICK FONE ROMN _MILT
ADOP BAPM BARM BASM BIRT BLES BURI CENS CHR CHRA CONF CREM DEAT EMIG FCOM GRAD IMMI NATU ORDN PROB RETI WILL EVEN
ANUL DIV DIVF ENGA MARB MARC MARL MARR MARS RESI OCCU EDUC RELI CAST DSCR IDNO NATI NCHI NMR PROP SSN FACT`.split(
    /\s+/,
  ),
);
const targets = new Map(
  Object.entries({
    HUSB: "INDI",
    WIFE: "INDI",
    CHIL: "INDI",
    FAMC: "FAM",
    FAMS: "FAM",
    SOUR: "SOUR",
    NOTE: "NOTE",
    REPO: "REPO",
    OBJE: "OBJE",
    SUBM: "SUBM",
  }),
);
const requiredPointers = new Set(["HUSB", "WIFE", "CHIL", "FAMC", "FAMS", "REPO", "SUBM"]);
const knownRecords = new Set([
  "HEAD",
  "INDI",
  "FAM",
  "SOUR",
  "REPO",
  "OBJE",
  "NOTE",
  "SUBM",
  "TRLR",
]);

function inspect(records: Entry[]) {
  const index = new Map(records.map((record) => [record.id, record.tag]));
  const skipped = new Map<string, Set<string>>();
  const unavailable = new Set<string>();
  const broken = new Set<string>();
  for (const record of records) {
    const context = record.id ?? record.tag;
    function visit(entry: Entry, path: string) {
      const { tag, value } = entry;
      const location = path ? `${path} / ${tag}` : context;
      if (!(path ? knownTags : knownRecords).has(tag)) {
        const affected = skipped.get(tag) ?? new Set();
        affected.add(context);
        skipped.set(tag, affected);
      }
      const target = targets.get(tag);
      const pointer = /^@[^@\s]+@$/.test(value);
      if (
        path &&
        (pointer || requiredPointers.has(tag)) &&
        (!index.has(value) || (target && index.get(value) !== target))
      ) {
        broken.add(`${location} → ${value || "(empty)"}`);
      }
      if (tag === "OBJE") unavailable.add(pointer ? `${location} → ${value}` : location);
      for (const child of entry.children) visit(child, location);
    }
    visit(record, "");
  }
  return { broken, unavailable, skipped };
}
export function Diagnostics({ project }: { project: Project }) {
  const { broken, unavailable, skipped } = inspect(project.records);
  return (
    <details className="diagnostics">
      <summary>
        Import report{" "}
        <span>
          {broken.size} broken links · {skipped.size} skipped tags · 0 media files imported
        </span>
      </summary>
      <p>All original data is preserved, including tags skipped during interpretation.</p>
      <a href={`/original?id=${project.id}`} download>
        Download original GEDCOM
      </a>
      {broken.size > 0 && (
        <>
          <h3>Missing or invalid references</h3>
          <ul>
            {Array.from(broken, (item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      )}
      {unavailable.size > 0 && (
        <>
          <h3>Unavailable media</h3>
          <p>
            The export contains references and descriptions only. No documents were downloaded or
            opened.
          </p>
          <ul>
            {Array.from(unavailable, (item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      )}
      {skipped.size > 0 && (
        <>
          <h3>Skipped tags</h3>
          <ul>
            {Array.from(skipped, ([tag, ids]) => (
              <li key={tag}>
                <strong>{tag}</strong> · {Array.from(ids).join(", ")}
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
