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
  await evidence.getByText(/Synthetic census.*Household 12/).click();
  await expect(evidence.getByText(/Vale Local Archive/)).toBeVisible();
  await claim.selectOption({ index: 1 });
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
