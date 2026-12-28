import type { Report } from "./chronology.ts";
import "./chronology.css";

export function Chronology({ reports, open }: { reports: Report[]; open: (id: string) => void }) {
  const flagged = reports.filter((r) => r.findings.length || r.unknown.length);
  return (
    <details className="chronology">
      <summary>
        Chronology audit · {flagged.length} of {reports.length} people
      </summary>
      <p>
        All people with date questions, age prompts or unknown birth and death values. Approximate
        years allow ±2 years. Overlapping dates are compatible.
      </p>
      <div>
        {flagged.map(({ person, findings, unknown }) => (
          <button type="button" key={person.id} onClick={() => open(person.id)}>
            <strong>
              {person.aliases[0]} {person.id}
            </strong>
            <small>
              Findings · {findings.length} / Unknown · {unknown.length}
            </small>
          </button>
        ))}
      </div>
    </details>
  );
}

export function DateFindings({ report }: { report: Report }) {
  const { findings, unknown } = report;
  if (!findings.length && !unknown.length) return null;
  return (
    <section aria-label="Date findings">
      <h3>Date findings</h3>
      <p>Approximate years allow ±2 years. Partial dates cover the entire month or year.</p>
      {findings.map((finding) => (
        <div className="finding" key={JSON.stringify(finding)}>
          <strong>{finding.title}</strong>
          <p>{finding.reason}</p>
          <div>{finding.left}</div>
          <div>{finding.right}</div>
        </div>
      ))}
      {unknown.length > 0 && (
        <div className="finding">
          <strong>Unknown dates · excluded from comparisons</strong>
          <p>{unknown.map((c) => c.label).join("\n")}</p>
        </div>
      )}
    </section>
  );
}
