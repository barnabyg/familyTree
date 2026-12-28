import { useState } from "react";
import type { Question } from "./questions.ts";
import { archives, planFor } from "./plan.ts";
import "./plan.css";

const checks = {
  parent:
    "Look for a record naming both child and parent. Compare addresses and occupations with the household. Living together alone cannot prove parentage.",
  duplicate:
    "Compare relatives, addresses and occupations across both records. Look for two separate households at the same time.",
  death: "Compare age, last address, occupation and informant with the known household.",
  birth:
    "Compare the parents, residence and occupation in the register with the family. A baptism may follow the birth by years.",
  lifespan:
    "Compare the parents and age on the death or burial record against each proposed birth. Check for a namesake.",
};

export function SearchPlan({ question }: { question: Question }) {
  const plan = planFor(question);
  const [regional, setRegional] = useState(plan.englandWales);
  const [message, setMessage] = useState("");
  async function copy(form: HTMLFormElement) {
    const data = new FormData(form);
    const terms = data
      .getAll("include")
      .map((field) => String(data.get(String(field))).trim())
      .filter(Boolean);
    if (!terms.length) {
      setMessage("Choose at least one non-empty field.");
      return;
    }
    try {
      await navigator.clipboard.writeText(terms.join("\n"));
      setMessage("Selected terms copied.");
    } catch {
      setMessage("Clipboard unavailable. Select and copy the text manually.");
    }
  }
  return (
    <section className="search-plan" aria-label="Search plan">
      <h3>Search plan</h3>
      <p>{checks[question.kind]}</p>
      <label>
        Research area
        <select
          value={regional ? "local" : "other"}
          onChange={(event) => {
            setRegional(event.target.value === "local");
            setMessage("");
          }}
        >
          <option value="other">Other or unknown</option>
          <option value="local">England and Wales</option>
        </select>
      </label>
      <p>
        {regional
          ? "Try parish registers before 1837 and civil registration from July 1837. Compare census households where available."
          : "Check the local archive catalogue for the place and period."}{" "}
        Coverage varies by district and year. A missing entry cannot rule out a match.
      </p>
      <p>
        Recorded dates · {plan.dates || "Unknown"}. Adjust the suggested windows and try spelling
        variants separately. These edits last until you leave the question.
      </p>
      <form
        onChange={() => setMessage("")}
        onSubmit={(event) => {
          event.preventDefault();
          void copy(event.currentTarget);
        }}
      >
        {Object.entries({
          ...plan.terms,
          "Record types": regional ? [...plan.records.values()].join("; ") : plan.generic,
        }).map(([name, value]) => (
          <div key={name}>
            <label htmlFor={name.replace(" ", "-")}>{name}</label>
            <input
              key={value}
              id={name.replace(" ", "-")}
              type="text"
              defaultValue={value}
              name={name}
            />
            <label>
              <input name="include" value={name} type="checkbox" aria-label={`Include ${name}`} />{" "}
              Include
            </label>
          </div>
        ))}
        <button type="submit">Copy selected terms</button>
        {message && <p role="status">{message}</p>}
      </form>
      {regional && (
        <>
          <p>
            Each archive opens in a new tab without your search terms. Paste only what you want to
            share.
          </p>
          {[...plan.records].map(([site, type]) => (
            <a key={site} href={archives[site]} target="_blank" rel="noopener noreferrer">
              {site} · {type}
            </a>
          ))}
        </>
      )}
    </section>
  );
}
