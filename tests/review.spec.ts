import { test, expect, upload } from "./fixture.ts";
import { demo } from "../src/demo.ts";

test("reject a parent link, restart, reopen and revise without pruning the imported tree", async ({
  page,
  archive,
}) => {
  await archive.restart(true);
  const queue = page.getByRole("dialog");
  const review = queue.getByRole("region", { name: "Your review" });
  const journal = queue.getByRole("region", { name: "Research journal" });
  const question = queue.getByRole("button", { name: /Was Arthur Vale a parent of Clara Vale/ });
  const filter = queue.getByLabel("Review state");
  const history = review.getByRole("article");
  async function start() {
    await page.getByRole("button", { name: /Clara Vale.*1865/ }).click();
    await page.getByRole("button", { name: "Research queue" }).click();
    await queue.getByLabel("Order").selectOption("Impact first");
  }
  async function conclude(value: string, reason: string) {
    await review.getByLabel("Claim assessment").selectOption(value);
    await review.getByLabel("Reasons").fill(reason);
    await review.getByRole("button", { name: "Save conclusion" }).click();
    await expect(history.first()).toContainText(reason);
  }
  await start();
  await expect(question).toContainText("Open · Unassessed");
  await question.click();
  await journal.getByText("Add evidence").click();
  await journal.getByLabel("Source reference").fill("Baptism register 1865");
  await journal.getByLabel("Interpretation").fill("The father is recorded as George.");
  await journal.getByLabel("Effect on the claim").selectOption("Contradicts");
  await journal.getByText("Save evidence").click();
  await expect(journal).toContainText("Contradicts · Baptism register 1865");
  await queue.getByRole("button", { name: /Your review · Open · Unassessed/ }).click();
  await expect(review.getByRole("heading", { name: "Your review" })).toBeFocused();
  await conclude("Rejected", "The register names a different father.");
  await expect(review).toContainText("Open · Rejected");
  await review.getByText("Resolve question").click();
  await expect(review).toContainText("Resolved · Rejected");
  await archive.restart();
  await start();
  await expect(queue.getByRole("listitem").first()).toBeVisible();
  await expect(question).toHaveCount(0);
  await filter.selectOption("Resolved");
  await expect(queue.getByRole("listitem")).toHaveCount(1);
  await expect(question).toContainText("Impact · 3");
  await question.click();
  await expect(queue).toContainText("Arthur Vale @I2@ · Edith Stone @I4@ · Walter Vale @I5@");
  await expect(queue).toContainText("Imported findings · Missing evidence");
  await expect(journal).toContainText("The father is recorded as George.");
  await review.getByText("Reopen question").click();
  await expect(review).toContainText("Open · Rejected");
  await conclude("Disputed", "The register could refer to another Clara.");
  await queue.getByText("Back to questions").click();
  await expect(queue.getByRole("listitem")).toHaveCount(0);
  await filter.selectOption("Open");
  await expect(question).toContainText("Open · Disputed");
  await archive.restart();
  await start();
  await question.click();
  await expect(history).toHaveCount(4);
  for (const [i, value] of [
    "The register could refer to another Clara.",
    "Question reopened",
    "Question resolved",
    "The register names a different father.",
  ].entries()) {
    await expect(history.nth(i)).toContainText(value);
    await expect(history.nth(i).getByRole("time")).toHaveText(/\d/);
  }
  await queue.getByText("Close", { exact: true }).click();
  const impact = page.getByRole("region", { name: "Link impact" });
  await impact.getByRole("combobox").selectOption({ index: 2 });
  await expect(impact).toContainText("3 ancestors lost");
});

test("defer without judging a claim and keep assessments local to each project", async ({
  page,
  archive,
}) => {
  await archive.restart(true);
  const queue = page.getByRole("dialog");
  const review = queue.getByRole("region", { name: "Your review" });
  async function open() {
    await page
      .getByRole("button", { name: /Arthur Vale.*1837/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Research queue" }).click();
    await queue.getByRole("button", { name: /When and where was Arthur/ }).click();
  }
  await open();
  await review.getByText("Defer question").click();
  await expect(review).toContainText("Deferred · Unassessed");
  await queue.getByText("Back to questions").click();
  await queue.getByLabel("Review state").selectOption("Deferred");
  await queue.getByRole("button", { name: /When and where was Arthur/ }).click();
  await review.getByLabel("Reasons").fill("   ");
  await review.getByText("Save conclusion").click();
  await expect(review.getByRole("alert")).toContainText("Give a reason");
  for (const label of ["Unsupported", "Tentative", "Supported", "Well supported"]) {
    await review.getByLabel("Claim assessment").selectOption(label);
    await review.getByLabel("Reasons").fill(`1837 · ${label} by the census`);
    await review.getByText("Save conclusion").click();
    await expect(review).toContainText(`Deferred · ${label}`);
  }
  await expect(review.getByRole("article")).toHaveCount(5);
  await queue.getByText("Close", { exact: true }).click();
  await upload(page, demo.replace("Weaver", "Tailor"), "Second.ged");
  await expect(page.getByRole("heading", { name: "Second.ged" })).toBeVisible();
  await open();
  await expect(review).toContainText("Open · Unassessed");
  await expect(review.getByRole("article")).toHaveCount(0);
});
