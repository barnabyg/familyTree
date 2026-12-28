import { useState, type SubmitEvent } from "react";
import { assessments, states, type Review } from "./reviews.ts";

export async function loadReviews(
  project: number,
  change?: { question: string; decision: Review["decision"] },
) {
  const response = await fetch(
    `/reviews?id=${project}`,
    change
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: change.question, ...change.decision }),
        }
      : {},
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data as Review[];
}

export function byQuestion(reviews: Review[]) {
  const result = new Map<string, Review[]>();
  for (const review of reviews) {
    const entries = result.get(review.question) ?? [];
    entries.push(review);
    result.set(review.question, entries);
  }
  return result;
}
export function latest(history: Review[] = []) {
  let state: (typeof states)[number] | undefined;
  let conclusion: Extract<Review["decision"], { assessment: string }> | undefined;
  for (const { decision } of history) {
    if ("state" in decision) state ??= decision.state;
    else conclusion ??= decision;
    if (state && conclusion) break;
  }
  return {
    state: state ?? "Open",
    assessment: conclusion?.assessment ?? "Unassessed",
    reason: conclusion?.reason,
  };
}

export function ReviewPanel({
  history,
  save,
}: {
  history: Review[];
  save: (decision: Review["decision"]) => Promise<void>;
}) {
  const { state, assessment, reason } = latest(history);
  const [saving, busy] = useState(false);
  const [error, fail] = useState("");
  async function record(decision: Review["decision"]) {
    busy(true);
    fail("");
    try {
      await save(decision);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not save the review.");
    } finally {
      busy(false);
    }
  }
  function conclude(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const choice = assessments.find((a) => a === form.get("assessment"));
    const explanation = String(form.get("reason") ?? "").trim();
    if (!explanation) return fail("Give a reason for this conclusion.");
    if (choice === assessment && explanation === reason)
      return fail("Change your assessment or reasons before saving.");
    if (choice) void record({ assessment: choice, reason: explanation });
  }
  return (
    <section className="journal review" aria-label="Your review">
      <h3 id="review-heading" tabIndex={-1}>
        Your review
      </h3>
      <p aria-live="polite">
        <strong>
          {state} · {assessment}
        </strong>
      </p>
      {reason && <p>Saved reasons · {reason}</p>}
      <p>Changing the question state keeps your assessment and the imported tree intact.</p>
      <div className="review-actions">
        {states
          .filter((s) => s !== state)
          .map((s) => (
            <button
              key={s}
              disabled={saving}
              type="button"
              onClick={() => void record({ state: s })}
            >
              {s === "Open"
                ? "Reopen question"
                : s === "Deferred"
                  ? "Defer question"
                  : "Resolve question"}
            </button>
          ))}
      </div>
      <form onSubmit={conclude}>
        <fieldset disabled={saving}>
          <label>
            Claim assessment
            <select name="assessment" defaultValue={assessment}>
              {assessments.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Reasons
            <textarea
              name="reason"
              required
              rows={3}
              placeholder="Which claim or date are you assessing? Explain how the evidence bears on it."
              defaultValue={reason}
            />
          </label>
          <button type="submit">Save conclusion</button>
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      <h3>Review history</h3>
      {!history.length && <p>No decisions recorded yet.</p>}
      {history.map(({ id, recorded, decision }) => (
        <article key={id}>
          <time dateTime={recorded}>{new Date(recorded).toLocaleString()}</time>
          {"state" in decision ? (
            <strong>
              Question {decision.state === "Open" ? "reopened" : decision.state.toLowerCase()}
            </strong>
          ) : (
            <>
              <strong>{decision.assessment}</strong>
              <p>{decision.reason}</p>
            </>
          )}
        </article>
      ))}
    </section>
  );
}
