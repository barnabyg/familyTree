import { readFile } from "node:fs/promises";
import { test, expect, upload } from "./fixture.ts";
import { demo } from "../src/demo.ts";

test("demo, recovery and search stay linked to the right project", async ({ page, archive }) => {
  await archive.restart(true);
  const search = page.getByRole("searchbox", { name: /Find a person/ });
  const details = page.getByRole("region", { name: "Person details" });
  await search.fill("Brooks");
  await page.getByRole("button", { name: /Clara/ }).click();
  await expect(details).toContainText("Leeds");
  await page.locator(".diagnostics summary").click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download original GEDCOM" }).click();
  const original = await readFile(await (await downloading).path());
  expect(original.equals(Buffer.from(demo))).toBe(true);
  await upload(
    page,
    demo.replaceAll("Clara", "Ada").replace("Leeds", "Bath").replace("@M1@\n", "@missing@\n"),
    "Second.ged",
  );
  await expect(search).toHaveValue("");
  await expect(page.locator(".diagnostics summary")).toContainText("1 broken link");
  await search.fill("Brooks");
  await page.getByRole("button", { name: /Ada/ }).click();
  await expect(details).toContainText("Bath");
  await expect(details).not.toContainText("Leeds");
  await upload(page, original, "Recovered.ged");
  await page.getByRole("button", { name: "Reopen project" }).click();
  await expect(page.locator("h1")).toHaveText("Vale family · Demo");
  await archive.restart(true);
  await expect(page.locator("#library option")).toHaveCount(2);
  await expect(details).toContainText("Leeds");
});

test("follow a parent to conflicting births, compare sources and reopen from the audit", async ({
  page,
  archive,
}) => {
  await archive.restart(true);
  await page.getByRole("button", { name: /Clara Vale.*1865/ }).click();
  const evidence = page.getByRole("region", { name: "Evidence" });
  const claim = evidence.getByRole("combobox");
  await claim.selectOption({ index: 1 });
  await expect(evidence).toContainText("No direct citation");
  await page
    .getByRole("region", { name: "Ancestry" })
    .getByRole("button", { name: /Arthur Vale/ })
    .click();
  const findings = page.getByRole("region", { name: "Date findings" });
  await expect(findings).toContainText("1837");
  await expect(findings).toContainText("1839");
  await claim.selectOption({ index: 2 });
  await evidence.getByText(/Synthetic census.*Household 12/).click();
  await expect(evidence.getByText(/Vale Local Archive/)).toBeVisible();
  await claim.selectOption({ index: 3 });
  await expect(evidence).toContainText("Entry 45");
  await expect(evidence).toContainText("Only family trees");
  const path = page.getByRole("navigation", { name: "Ancestry path" });
  await path.getByRole("button", { name: /Clara/ }).click();
  await expect(findings).toHaveCount(0);
  await expect(evidence).not.toContainText("Entry 45");
  await page.getByText(/Chronology audit/).click();
  await page.getByRole("button", { name: /Arthur Vale.*Findings/ }).click();
  await expect(findings).toContainText("Incompatible birth dates");
  await expect(path).toHaveCount(0);
  await expect(page.getByLabel("Timeline")).toContainText("1839");
});

test("a possible duplicate outside the ancestry stays out of impact and coverage", async ({
  page,
  archive,
}) => {
  await archive.restart(true);
  await page.getByRole("button", { name: /Clara Vale.*1865/ }).click();
  const impact = page.getByRole("region", { name: "Link impact" });
  await impact.getByRole("combobox").selectOption({ index: 2 });
  await expect(impact).toContainText("3 ancestors lost");
  for (const person of ["Arthur Vale @I2@", "Edith Stone @I4@", "Walter Vale @I5@"])
    await expect(impact).toContainText(person);
  await expect(impact).not.toContainText("@I6@");
  await page.getByText("Possible duplicates · 1").click();
  await page.getByRole("button", { name: /@I4@ and @I6@/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Shared birthplace · Ripon");
  await expect(dialog).toContainText("Weaver");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(impact).toContainText("3 ancestors lost");
  await page.getByText("Evidence coverage by generation").click();
  const generations = page.locator(".generation");
  await expect(generations).toHaveCount(3);
  await expect(generations.nth(1)).toContainText("Direct parent links · 1/2");
  await expect(generations.last()).toContainText("Cited births · 1/2 · 1 unknown");
  await generations.last().locator("summary").first().click();
  await expect(generations.last()).toContainText("Tree only");
  await expect(generations.last()).not.toContainText("@I6@");
});

test("research an impactful parent link offline and keep the search on that claim", async ({
  page,
  archive,
}) => {
  await archive.restart(true);
  async function open() {
    await page.getByRole("button", { name: /Clara Vale.*1865/ }).click();
    await page.getByRole("button", { name: "Research queue" }).click();
    await page.getByRole("combobox", { name: "Order" }).selectOption("Impact first");
    await page
      .getByRole("dialog")
      .getByRole("listitem")
      .first()
      .getByRole("button", { name: /Was Arthur Vale a parent/ })
      .click();
  }
  await open();
  const queue = page.getByRole("dialog");
  await expect(queue).toContainText("Impact · 3");
  const plan = queue.getByRole("region", { name: "Search plan" });
  await plan.getByLabel("Research area").selectOption({ label: "England and Wales" });
  await expect(plan.getByRole("link", { name: /FreeBMD/ })).toBeVisible();
  const dates = plan.getByLabel("Date windows", { exact: true });
  await expect(dates).toHaveValue("1864–1866");
  await dates.fill("1863–1867");
  const scope = [
    await plan.getByLabel("Names", { exact: true }).inputValue(),
    await dates.inputValue(),
  ].join(" · ");
  const journal = queue.getByRole("region", { name: "Research journal" });
  await journal.getByText("Log a search").click();
  await journal.getByLabel("Collection").fill("Local birth index");
  await journal.getByLabel("Search scope").fill(scope);
  await journal.getByLabel("Outcome").selectOption("No matches");
  await journal.getByRole("button", { name: "Save search" }).click();
  await expect(journal).toContainText("Clara Vale · 1863–1867");
  await expect(dates).toHaveValue("1863–1867");
  await archive.restart();
  await open();
  await expect(journal).toContainText("Local birth index · No matches");
  await expect(journal).toContainText("Clara Vale · 1863–1867");
  await expect(dates).toHaveValue("1864–1866");
  await queue.getByText("Back to questions").click();
  await queue.getByRole("button", { name: /Was Clara Vale a parent/ }).click();
  await expect(journal).toContainText("No searches or evidence");
});
